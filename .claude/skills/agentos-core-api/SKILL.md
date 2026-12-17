---
name: agentos-core-api
description: Read and change agentOS and Calmony data directly through the Core API, using the user's signed-in agentOS session in Chrome (Claude in Chrome), for any company short name. Use when asked to look up, count, list, export, check or change agentOS records (tenancies, landlords, properties, maintenance jobs, accounts, billing, staff and so on), to run an agentOS action or report, or to answer a question about a customer's agentOS data. Includes the full list of controllers, filters and actions.
---

# agentOS Core API through the signed-in browser

agentOS (and Calmony, which runs the same software) has a JSON API on every screen's controller, called the Core API. When you are signed in to agentOS in Chrome, a page on that site can call it with your session, so nothing needs setting up: no keys, no tokens, no partner app. You call it from the agentOS tab with the Claude in Chrome JavaScript tool.

What you can see and do is exactly what the signed-in user can see and do on the screens. A master (agentOS staff) login can open any company by its short name.

## Rules before anything else

1. **Reading is free. Changing needs a clear yes.** `CoreApiFields`, `CoreApiRead`, `CoreApiQuery`, `CoreApiQueryWithFilter`, `CoreApiModelReferenceQuery`, `CoreApiDownload` and reports only read. `CoreApiCreate`, `CoreApiUpdate`, `CoreApiDelete`, `CoreApiExecute` and the upload and remove-file calls change live customer data. Do one of those only when the user has asked for that specific change, and first tell them the company, the record and the exact values and wait for a yes. One change at a time, then read the record back to check it.
2. **Some actions reach outside agentOS**: sending email, SMS or letters, taking or sending money, posting to accounts, registering deposits, sending to portals, running credit or AML checks. These cannot be undone. Never run one as a test, and never as part of working something out.
3. **This is live customer data.** Fetch only the fields you need. Do not copy personal details (names, emails, phone numbers, bank details) into other services, and keep them out of your answers unless the user asked for them.
4. **Billing (`letmcbilling`) is read only** unless the user plainly tells you to change it in this conversation. Charges, refunds and product changes there bill real customers.
5. **Never type a password or sign in.** If a call answers 401, or the page shows the sign-in screen, ask the user to sign in and then carry on.
6. **A 500 writes to the live error log.** Do not retry a failing call in a loop; change the request or stop and say what happened.

## How to call it

Open (or use) a tab on the platform, signed in:

- agentOS: `https://login.agentos.com/<shortname>`
- Calmony: `https://banking.calmonyapp.com/<shortname>`

Then run `fetch` in that tab with a path that starts with the company short name:

```
/<shortname>/<Controller>/<Operation>?<parameters>
```

- `<shortname>` is the company, for example `agentosdemo` (the test company). `master` is the agentOS master area and `letmcbilling` is agentOS's own billing company. To work on another company, change the short name in the path. The tab can stay where it is.
- `<Controller>` is a name from the controller list below, for example `LettingsTenancy`.
- Use relative paths, as above. Do not use `/api/...`; that is for keys and partner apps and fails with a browser session.
- The two platforms are separate. A tab on agentOS cannot read Calmony and the other way round.

A helper to define once in the tab (the Claude in Chrome JavaScript tool allows top-level `await`):

```js
window.core = async (method, path, body) => {
  const r = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch (e) { data = text; }
  return { status: r.status, total: r.headers.get('X-Total-Count'), data };
};
```

```js
// 5 landlords in the test company
await core('POST', '/agentosdemo/LettingsLandlord/CoreApiQueryWithFilter?fields=OID,DisplayName&count=5', {});
```

## Operations

Every controller has the same operations.

| Operation | Call | What it does |
|---|---|---|
| `CoreApiFields` | `GET /<co>/<Controller>/CoreApiFields` | The record's field names with type, required and read-only. Start here. |
| `CoreApiQueryWithFilter` | `POST …/CoreApiQueryWithFilter?fields=a,b,c` with a JSON filter body (`{}` for the screen's defaults) | The list a screen shows, filtered. The main way to list records. |
| `CoreApiQuery` | `GET …/CoreApiQuery?fields=a,b,c[&query=text][&parentOID=…]` | A simple list or text search. On a screen that has a filter panel it answers `[]` unless you pass `query=`; use `CoreApiQueryWithFilter` there. |
| `CoreApiRead` | `GET …/CoreApiRead?OID=<oid>[&fields=a,b,c]` | One record. Without `fields` you get every field. |
| `CoreApiModelReferenceQuery` | `GET …/CoreApiModelReferenceQuery[?itemFilter=text]` | The pick list for a linked record (what a dropdown shows): `OID`, `DisplayName`, `DisplayInformation`. Use it to turn a name into an OID. |
| `CoreApiDownload` | `GET …/CoreApiDownload?OID=<oid>` | The file behind a record (an invoice PDF, a document). |
| `CoreApiCreate` | `POST …/CoreApiCreate[?parentOID=…]` with the new record's fields | Creates a record. **Changes data.** |
| `CoreApiUpdate` | `PUT …/CoreApiUpdate` with `{"OID":"…", <only the fields to change>}` | Changes a record. Send only what changes. **Changes data.** |
| `CoreApiDelete` | `DELETE …/CoreApiDelete?OID=<oid>` | Deletes a record. **Changes data.** Answers 422 with the reason if agentOS's rules keep the record. |
| `CoreApiExecute` | `POST …/CoreApiExecute?OID=<oid>&executeMethod=<Action>` with the action's inputs as JSON | Runs one of the record's actions (the Actions menu on a screen). **Changes data.** |
| Files | `POST …/CoreApiUploadFile`, `POST …/CoreApiFullUploadFile`, `DELETE …/CoreApiRemoveFile`, `POST …/CoreApiPhotosUploadFile`, `DELETE …/CoreApiPhotosRemoveFile` (all take `OID`) | Add or remove a record's files and photos. **Changes data.** |

`fields` is required on both query calls (400 without it). A field name that does not exist on the record is dropped without an error, so if a field you asked for is missing from the answer, check its name with `CoreApiFields`. `OID` and `IsArchived` always come back.

### Paging, counting and narrowing

These go on the query string of either query call:

- `count=` how many rows to return, `offset=` how many to skip.
- The total before paging comes back in the `X-Total-Count` response header. `count=0` returns `[]` and just the total, which is the cheap way to count.
- `modifiedSince=` and `modifiedUntil=` (ISO date-times, UTC) keep records last changed in that window.
- `branchId=<branch OID>` keeps records owned by that branch.
- One answer holds at most 30,000 rows. For a big table, page with `count` and `offset`, or go a day or a month at a time with the filter's dates.

### What records look like

- **OID** is a record's id, written like `{060a-0035-5302-678f}`. The first four hex digits are the record type. Put it through `encodeURIComponent` in a URL.
- **Linked records** come back as two fields: the name and the id. Asking for `Branch` gives `"Branch":"Cardiff Branch","BranchOID":"{0004-…}"`.
- **Sending a linked record** (in a filter, a create, an update or an action): `"Branch":{"OID":"{0004-…}"}`. `{"OID":"0"}` means none or all.
- **Dates** are ISO text, `2026-12-18T00:00:00`. An empty date comes back as `1753-01-01T00:00:00`.
- **Choices** (enums) are sent as the choice's name as text, for example `"Show":"ShowAll"`.
- **Archived** records are left out of lists unless the screen's filter has a switch for them.
- The `OID` key appears twice in list rows. That is harmless.

### Child lists and `parentOID`

Many lists belong to a parent record: an invoice's charges, a customer's billing branches, a tenancy's notes. Call the child controller with the parent's id: `…/BillingCharge/CoreApiQuery?fields=…&parentOID=<invoice OID>`. In the controller list below, `Parent > Child(Grandchild)` shows which controllers are used under which. Some child lists answer 500 without `parentOID`.

### Filters

`CoreApiQueryWithFilter` takes the same filter the screen's filter panel has. The body `{}` uses the screen's defaults, which often means "my own items, recent dates, not archived", so set every filter field that matters to the question. The filter fields for each record type are in the action list below, on its heading line (`filter: …`). If a filter you sent seems ignored, add these base fields, which some screens expect: `"RefreshSuccess":false,"DisplayName":"","DisplayInformation":"","RID":1,"CustomDataRID":1`.

### Actions

A record's actions are the entries in its Actions menu. The action list below gives every action by record type with its inputs.

- `executeMethod` is the action's name from the list, for example `CancelProposed`. The long form `LettingsTenancyModel_CancelProposedAction` also works.
- People-type records (landlords, tenants, vendors, contractors and so on) also have the `Person` actions.
- To see which actions a particular record offers right now: `GET /<co>/ModelActions/?OID=<oid>&parentOID=0&restrictToController=<Controller>`. It returns the menu as HTML; read the `executeMethod=` values and titles from it.
- To see an action's choices (dropdown options, defaults), load the action's own form address from that menu with GET and read the field names and options. Loading the form changes nothing. Do not POST it.
- An action agentOS would not offer on that record answers 409 `action_unavailable`. A broken rule (a missing value, a negative amount) answers with the rule's message and nothing is done. A few actions only preview through the API and answer 422; those must be finished on the screen.
- Every action run is written to the user's timeline in agentOS under their name.

### Reports

- `GET /<co>/Reports/CoreApiReports` lists the reports the user may run.
- `POST /<co>/Reports/CoreApiReport?reportName=<name>&format=json` with the report's filter fields as the body runs one and returns its tables as columns and rows. Add `table=` to pick one table, and `format=csv` to get that table as CSV.
- `GET /<co>/Reports/CoreApiReportPeriods?reportName=<name>` lists the saved periods of an overnight report; pass one as `period=`.

## When a call fails

| Status | Meaning | What to do |
|---|---|---|
| 400 | Missing `fields`, no valid field names, bad JSON, unknown action | Read the message; check names with `CoreApiFields` and the lists below. |
| 401 | Not signed in | Ask the user to sign in. |
| 403 | The user's level or branch does not allow it, or the company has ended | Say so. Do not look for a way round it. |
| 404 | No such record, or no such controller | Check the OID and the controller name. An HTML 404 page means the path is wrong. |
| 409 | The action is not available on this record now | Re-read the record; tell the user. |
| 422 | agentOS's rules refused the delete or the action | Pass the reason on. |
| 500 | The call broke on the server | Do not repeat it. Often a child list called without `parentOID`, or a list that needs `CoreApiQueryWithFilter`. `/master/Company/CoreApiQuery` is known to do this. |

## Working well in the browser tool

- The JavaScript tool returns only a short piece of text (about 1,000 characters) and refuses output that looks like cookies or query strings. Do the counting, grouping and summing inside the page and return the summary, not the rows. Keep big results in a `window` variable between calls.
- One call must finish in about 45 seconds. Split long jobs: page through with `count` and `offset`, keep progress in a `window` variable, and continue in the next call.
- To hand the user a file, build a `Blob` in the page and trigger a download; Chrome saves it to their downloads folder.
- Start small: `count=0` for the size, then `count=5` to see the shape, then the full pull.
- To find a company's short name, ask the user; it is the first part of the address when they have that company open.

## A worked example

"How many live fully managed tenancies does `agentosdemo` have per branch?"

```js
// 1. What can I filter by, and what are the fields called?
(await core('GET', '/agentosdemo/LettingsTenancy/CoreApiFields')).data.fields.map(f => f.name);
// 2. The service type's id
(await core('GET', '/agentosdemo/LettingsService/CoreApiModelReferenceQuery')).data;
// 3. Count, grouped in the page
const r = await core('POST',
  '/agentosdemo/LettingsTenancy/CoreApiQueryWithFilter?fields=OID,Branch,ServiceType',
  { ServiceType: { OID: '{0609-…}' }, ExcludeClosedTenancies: true });
const by = {}; r.data.forEach(t => by[t.Branch] = (by[t.Branch] || 0) + 1); by;
```

## How to read the two lists

**Controllers.** Grouped by area of the product. Each line is a controller you can put in the path, with its screen title in quotes where the name does not say it. After `>` are the controllers used under it with its OID as `parentOID`; brackets nest further levels. The same controller can appear under several parents.

**Actions and filters.** Grouped by record type, which is nearly always also the controller name. The heading line gives the screen's filter fields, if it has a filter. Each line under it is an action: its `executeMethod` name, its menu title in quotes, and its inputs in brackets. Input types:

| Written as | Send |
|---|---|
| `Name` | text |
| `Name>Type` | a linked record, `{"OID":"…"}`; look ids up with `/<co>/<Type>/CoreApiModelReferenceQuery` |
| `Name:refs` | a list of linked records |
| `Name:oid`, `Name:oids` | an OID as text, or a list of them |
| `Name:date` | ISO date or date-time |
| `Name:bool` | `true` or `false` |
| `Name:num`, `Name:int` | a number |
| `Name:enum` | a choice, sent as its name; read the options from the action's form or the screen |
| `Name:multi` | a multi-choice filter, `{"SelectedValues":[0,1,…]}` using the options' numbers |
| `Name:list` | a list of choices |

An action with no brackets takes no inputs. These lists were generated from the agentOS source on 18 December 2026; if a name here is refused, check it against `CoreApiFields` or the record's action menu, which are always current.

## Controllers (417 controllers, 863 places they are used)

**Accounting**
- BillingAccount "Billing Accounts" > BillingInvoice(BillingCharge), Contact, Documents, FinanceAutoTransfer, FinanceEntry, FinanceInvoice, FinanceModulrPaymentRequest, LettingsTenantStatementEntry, ReferencingDocument(Document)
- BillingAccountOwingMoney "Billing Account Chase"
- BillingCustomer "Billing Customers" > BillingAccount(BillingClientCharge, BillingInvoice(BillingCharge), Contact, Documents, FinanceAutoTransfer, FinanceEntry, FinanceInvoice, LettingsTenantStatementEntry, ReferencingDocument(Document)), BillingBranch(BillingProduct)
- BillingInvoice "Billing Invoices" > BillingCharge
- BillingProductType "Billing Product Types"
- BulkCalmonyVerify "Calmony Payee Verifications"
- CalmonyBankAccount "Calmony Accounts" > ApplicationEmailTemplate(Documents), ApplicationSMSTemplate, BulkCalmonyVerify, CalmonyBulkPayment(CalmonyBulkPaymentItem), CalmonyPayee(CredasAMLCheck(CredasAMLNote, Document), CredasAMLCheckV2(CredasAMLNoteV2, Document), CreditCheck, Document, FinanceBankAccount, FinanceEntry, FinanceModulrPaymentRequest, Notes, ReferencingCheck, UserCRM, UserCRMTimeline, VerifyReport), CalmonyPayeeUnknownSource, CalmonyPayment, DualAuthorisePayments, FinanceBankAccountBranchAccess, FinanceBankStatementLetter, FinanceContractorInvoiceDeductionPayment, FinanceDrawDownPaidSales, FinanceModulrPaymentRequest, FinancePayPeopleCredit, FinancePayment(FinancePaymentItem, FinanceStatementEntry), FinanceStatementEntry, HistoricDrawDownReports, PaymentsDualAuthoriseDeclined, PooledAccountMemberDetails
- FinanceAutoTransfer "Auto Transfers"
- FinanceBankAccount "Bank Accounts" > FinanceBankAccountBranchAccess, FinanceBankCards, FinanceBankCashCheque, FinanceContractorInvoiceDeductionPayment, FinanceDrawDownPaidSales, FinanceModulrPaymentRequest, FinancePayPeopleCredit, FinancePayment(FinancePaymentItem, FinanceStatementEntry), FinancePaymentItemDD, FinancePaymentItemDDDelayed, FinanceStatementEntry, HistoricDrawDownReports, TenantsSetupDD
- FinanceEntry "View Accounts"
- FinanceInvoice "Invoices"
- FinanceInvoiceChase "Chase Unpaid Invoices"
- FinanceTransaction
- TenantsOwingMoney "Rent Chase"

**Growth**
- LRLandlordLookupResult "Land Registry Searches" > LRLandlordLookupResultOwner
- MarketWatchCompetitor "Competitor Watch" > MarketWatchCompetitorTurnover, MarketWatchLead, MarketWatchLettingsDueReductionLeads, MarketWatchLettingsLetLeads, MarketWatchLettingsOnMarketLeads, MarketWatchLettingsOverdueReductionLeads, MarketWatchLettingsReducedLeads, MarketWatchSalesDueReductionLeads, MarketWatchSalesOnMarketLeads, MarketWatchSalesOverdueReductionLeads, MarketWatchSalesReducedLeads, MarketWatchSalesSoldLeads, MarketWatchSalesWithdrawnLeads
- MarketWatchLead "Agent Watch" > LettingsProspectMatchingProperty, MarketWatchLeadChange, MarketWatchPropertyTimeline
- MarketWatchSubscription "Area Watch" > MarketWatchCompetitorLettings, MarketWatchCompetitorLettingsCeasedTrading, MarketWatchCompetitorSales, MarketWatchCompetitorSalesCeasedTrading, MarketWatchCompetitorTurnover, MarketWatchCompetitorVulnerability, MarketWatchLead, MarketWatchLettingsDueReductionLeads, MarketWatchLettingsLetLeads, MarketWatchLettingsOnMarketLeads, MarketWatchLettingsOverdueReductionLeads, MarketWatchLettingsReducedLeads, MarketWatchSalesDueReductionLeads, MarketWatchSalesOnMarketLeads, MarketWatchSalesOverdueReductionLeads, MarketWatchSalesReducedLeads, MarketWatchSalesSoldLeads, MarketWatchSalesWithdrawnLeads, StockManagementLettingsRelationship, StockManagementSalesLostAppraisals, StockManagementSalesRelationship

**Lettings**
- ApplicationLogin "CRM GDPR Logins"
- LRLandlordLookupResult "Land Registry Searches" > LRLandlordLookupResultOwner
- LettingsAddTenancyWorkItem > LettingsAddTenancyAttachment(Documents)
- LettingsLandlord "Landlords" > Contact, CredasAMLCheck(CredasAMLNote, Document), CredasAMLCheckV2(CredasAMLNoteV2, Document), CreditCheck, DiaryAppointment, DocumentLinkBase, Documents, ElectronicSignEnvelope(ElectronicSignRecipient), FinanceAutoTransfer, FinanceEntry, FinanceInvoice, FinanceModulrPaymentRequest, FinanceStandingOrder(FinanceStatementEntry), GDPRConsentItemValue, GDPRHistoricConsentItemValue, LRLandlordLookupResult, LetterToContactMapping, LettingsBondSchemeID, LettingsFee, LettingsNRL, LettingsProperty, LettingsTenantStatementEntry, Notes, ReferencingCheck, ReferencingDocument, UserCRM, UserCRMTimeline, VerifyReport
- LettingsOffer "Offers" > Documents
- LettingsProgressionItemResult "To do List" > DocumentLinkBase, Documents
- LettingsProspect "Applicants" > Contact, CredasAMLCheck(CredasAMLNote, Document), CredasAMLCheckV2(CredasAMLNoteV2, Document), CreditCheck, DiaryAppointment, DocumentLinkBase, Documents, ElectronicSignEnvelope(ElectronicSignRecipient), FinanceEntry, FinanceInvoice, FinanceModulrPaymentRequest, FinanceStandingOrder(FinanceStatementEntry), GDPRConsentItemValue, GDPRHistoricConsentItemValue, LettingsProspectArea, LettingsProspectLettingsFacility, LettingsProspectMatchingTenancies, LettingsProspectMatchingTenanciesAI, LettingsProspectPropertyFacility, LettingsProspectPropertyLink, Notes, ReferencingCheck, ReferencingDocument, UserCRM, UserCRMTimeline
- LettingsProspectNotify "Notify Applicants"
- LettingsTenancy "Tenancies"
- LettingsTenancyExtension "Tenancy Extensions"
- LettingsTenancyInspections "Inspections"
- LettingsTenancyProgression "Lettings Progression"
- LettingsTenant "Tenants" > Contact, CredasAMLCheck(CredasAMLNote, Document), CredasAMLCheckV2(CredasAMLNoteV2, Document), CreditCheck, DiaryAppointment, DocumentLinkBase, Documents, ElectronicSignEnvelope(ElectronicSignRecipient), FinanceAutoTransfer, FinanceEntry, FinanceInvoice, FinanceModulrPaymentRequest, FinanceStandingOrder(FinanceStatementEntry), GDPRConsentItemValue, GDPRHistoricConsentItemValue, LetterToContactMapping, LettingsBondSchemeID, LettingsTenantStatementEntry, Notes, PropertyKey, ReferencingCheck, ReferencingDocument, UserCRM, UserCRMTimeline
- PropertyBlock "Property Blocks" > FinanceAutoTransfer, LettingsProperty, LettingsTenancy, MaintenanceCertificate, MaintenanceJob, PropertyBlockNote, PropertyBlockPLReport, PropertyKeyBunch, PropertyNotes(MessagingAttachment, MessagingRecipient), PropertyOwnableBlock
- PropertyKey "Key Management"
- PropertyKeyBunch "Key Book" > PropertyKey, PropertyKeyBunch
- PropertyMortgage "Mortgages"
- PropertyOwnable "Properties" > DiaryAppointment, DocumentLinkBase, Documents, FinanceAutoTransfer, LettingsFee, LettingsProperty(LettingsPropertyShareHolder), LettingsTenancy(DocumentDistribution, DocumentLinkBase, Documents, ElectronicSignEnvelope(ElectronicSignRecipient), LettingsAssociatedAgent, LettingsClosingInspectionItem(PropertyPhoto), LettingsCondition, LettingsDepositDisputeItem, LettingsDepositNote, LettingsFacility, LettingsFee, LettingsInterimInspection(PropertyPhoto), LettingsInventoryItem(PropertyPhoto), LettingsOffer, LettingsProgressionItemResult(DocumentLinkBase, Documents), LettingsProperty, LettingsProspectMatchingProperty, LettingsProspectPotentialMatchingProperty, LettingsRent(LettingsRentLink), LettingsTenancyAutoChargeOverride, LettingsTenancyContractorLink, LettingsTenancyEndNotice, LettingsTenancyExtension, LettingsTenancyInventoryRoomOrder, LettingsTenancyNote, LettingsTenancyRentIncreaseNotice, LettingsTenancyUtilityAndServiceCharge(LettingsTenancyUtilityAndServiceChargeLink), LettingsTenant, MarketWatchPropertyTimeline), MaintenanceCertificate, MaintenanceJob(Document, DocumentLinkBase), MaintenancePreference, MarketWatchPropertyTimeline, PortalAdditionalMedia(Document), PropertyFacility, PropertyFeedbackLettings(Documents), PropertyKeyBunch(PropertyKey, PropertyKeyBunch), PropertyKeyMovementOffice, PropertyKeyMovementTenant, PropertyMortgage, PropertyNotes(MessagingAttachment, MessagingRecipient), PropertyPhoto, PropertyProgressionItemResult(DocumentLinkBase, Documents), PropertyReceivershipCase(PropertyReceivershipExitStrategy, PropertyReceivershipLitigation), PropertyRoom
- PropertyProgression
- PropertyReceivershipCase "Repossession Cases" > PropertyReceivershipExitStrategy, PropertyReceivershipLitigation

**Maintenance**
- LettingsTenancyInspections "Manage Inspections"
- MaintenanceCertificate "Certificates" > DocumentLinkBase, Documents, MaintenanceCertificateNote
- MaintenanceContractor "Contractors" > Contact, CredasAMLCheck(CredasAMLNote, Document), CredasAMLCheckV2(CredasAMLNoteV2, Document), CreditCheck, DiaryAppointment, DocumentLinkBase, Documents, ElectronicSignEnvelope(ElectronicSignRecipient), FinanceAutoTransfer, FinanceEntry, FinanceInvoice, FinanceModulrPaymentRequest, FinanceStandingOrder(FinanceStatementEntry), GDPRConsentItemValue, GDPRHistoricConsentItemValue, LetterToContactMapping, LettingsTenantStatementEntry, MaintenanceContractorAreaLink, MaintenanceJob(Document), MaintenanceSubmittedInvoice, Notes, ReferencingCheck, ReferencingDocument, UserCRM, UserCRMTimeline
- MaintenanceJob "Maintenance Jobs" > DocumentLinkBase, Documents, MaintenanceNote, MaintenancePreference, MaintenanceSubmittedInvoice
- MaintenanceSubmittedInvoice "Submitted Invoices" > DocumentLinkBase, Documents

**MasterReports**
- APIUsageReport
- ApiBillingReport
- Batch "Overnight Batches"
- ErrorLog "Event Log"
- RightmoveRealtimeQueueItem "Rightmove Queue Items"

**Office**
- AllocatedWork "Monitor Allocated Work"
- AllocatedWorkAgentGrid "agentPA Reminders"
- ApplicationEmailTemplate "Email Templates" > Documents
- ApplicationLogin "GDPR Online Logins" > GDPRConsentItemValue, GDPRHistoricConsentItemValue, UserCRM, UserCRMTimeline
- ApplicationSMSTemplate "SMS Templates"
- Branch "Branches" > EquifaxScoreSettings, FinanceEntry, LettingsBondSchemeContractor, LettingsBondSchemeID, PropertyArea
- BulkUpload > BulkUploadPreAssignUser(BulkUploadPreAssignContact), LettingsTenancy, PropertyArea, PropertyOwnable, SalesInstruction, User
- CredasAMLCheck "AML, R2R & ID Checks (Historic)" > CredasAMLNote, Document
- CredasAMLCheckV2 "AML, R2R & ID Checks" > CredasAMLNoteV2, Document
- CreditCheck "Credit Checks" > CreditCheckCCJ, CreditCheckCompanyDirector(CreditCheckCompanyAppointment), CreditCheckInsolvency(CreditCheckAddress), CreditCheckNote
- CustomDocumentTemplate "Custom Document Templates"
- DiaryAllocation "Diary Allocations"
- DiaryAppointment "Diary" > DiaryPropertyLink, DiarySalesLink, DiaryUserLink
- DocumentDistribution "Information Sheet" > DocumentDistributionItem
- DocumentDistributionItemAll "All Information Sheets"
- ElectronicSignEnvelope "Signatures" > ElectronicSignDocuments, ElectronicSignLetter, ElectronicSignNote, ElectronicSignRecipient
- ExternalAppointmentRequest "Online Appointment Requests"
- FinanceBankDetails "Bank Details"
- FinanceModulrPaymentRequest "Outstanding Payment Requests"
- GDPRConsentedChase "GDPR Consent Chase"
- GDPRConsentedMarketing
- GDPRDataClean
- GDPRExportRequest "GDPR Data Export Requests"
- LettingsApplicantWorkItem "Applicant Work Items" > ReferencingDocument
- MaintenanceFixFloWorkItem "FixFlo Maintenance Request" > Document
- MessagingMessage "Message"
- MessagingNote > MessagingAttachment, MessagingRecipient
- MessagingWorkItem "Messaging Work Items" > MessagingAttachment, MessagingRecipient
- Notes
- Postbag > ApplicationLetter, AuthoriseLetters, AuthorisedWhistl, LettersToPost, LettersToPostHeaded, PostedWhistl, PreAuthorisedWhistl
- ReferencingCheck "Historic Credit Checks" > ReferencingAddress, ReferencingApplicant, ReferencingCCJ, ReferencingER, ReferencingNoC
- ReminderItem "Reminders"
- StandardDocument "Standard Documents"
- SystemLetterTemplate "System Letter Templates"
- UsersRequiringAMLCheck "Outstanding AML, R2R & ID Checks"

**PropertyNote**
- MessagingAttachment "Attachments"
- MessagingRecipient "Recipients"

**Sales**
- LRLandlordLookupResult "Land Registry Searches" > LRLandlordLookupResultOwner
- PropertyDeveloper "Developers" > Contact, CredasAMLCheck(CredasAMLNote, Document), CredasAMLCheckV2(CredasAMLNoteV2, Document), Documents, ElectronicSignEnvelope(ElectronicSignRecipient), FinanceEntry, FinanceInvoice, FinanceModulrPaymentRequest, FinanceStandingOrder(FinanceStatementEntry), GDPRConsentItemValue, GDPRHistoricConsentItemValue, Notes, PropertyDeveloperPreferredAgent, PropertyDeveloperSite(Documents, PropertyDeveloperSiteNote), UserCRM, UserCRMTimeline
- SalesAgent "Estate Agents" > Contact, CredasAMLCheck(DocumentLinkBase, Documents), CredasAMLCheckV2(CredasAMLNoteV2, DocumentLinkBase, Documents), DocumentLinkBase, Documents, ElectronicSignEnvelope(ElectronicSignRecipient), FinanceEntry, FinanceInvoice, FinanceModulrPaymentRequest, FinanceStandingOrder(FinanceStatementEntry), GDPRConsentItemValue, GDPRHistoricConsentItemValue, Notes, UserCRM, UserCRMTimeline
- SalesApplicantBuyer "Buyers" > Contact, CredasAMLCheck(CredasAMLNote, Document), CredasAMLCheckV2(CredasAMLNoteV2, Document), DiaryAppointment, DocumentLinkBase, Documents, ElectronicSignEnvelope(ElectronicSignRecipient), FinanceEntry, FinanceInvoice, FinanceModulrPaymentRequest, FinanceStandingOrder(FinanceStatementEntry), GDPRConsentItemValue, GDPRHistoricConsentItemValue, Notes, SalesApplicantBuyerArea, SalesApplicantBuyerMatchingProperty, SalesApplicantBuyerUnsuitableProperty, SalesOffer, UserCRM, UserCRMTimeline
- SalesApplicantBuyerNotify "Buyers to Call"
- SalesEnquiry "Contacts"
- SalesInstruction "Valuations & Instructions" > DiaryAppointment, DocumentLinkBase, Documents, ElectronicSignEnvelope(ElectronicSignRecipient), MaintenanceJob(Document, DocumentLinkBase), MarketWatchPropertyTimeline, PortalAdditionalMedia(Document), PropertyFeedbackSales(Documents), PropertyMortgage, PropertyPhoto, PropertyRoom, SalesAssociatedAgent(SalesAssociatedAgentNote), SalesAutoCharge, SalesChainBase, SalesEnquiry, SalesFeature, SalesInstructionNote, SalesMatchingApplicants, SalesNote(MessagingAttachment, MessagingRecipient), SalesOffer(Documents, SalesOfferNote), SalesPartExchange(FinanceSalesPartExchangeAssociatedTransactions, SalesAgent, SalesPartExchangeDeveloper, SalesPartExchangeNote, SalesPartExchangeValuation), SalesPriceHistoryNote, SalesProgressionItemResult(Documents), SalesRepossession, SalesUpdate, SalesVendor
- SalesInstructionFees "Fees Pipeline"
- SalesInstructionProgression "Progression & Chain"
- SalesMatchingApplicants "Buyer Matcher"
- SalesMortgageProvider "Mortgage Providers" > Contact, CredasAMLCheck(CredasAMLNote, Document), CredasAMLCheckV2(CredasAMLNoteV2, Document), DocumentLinkBase, Documents, ElectronicSignEnvelope(ElectronicSignRecipient), FinanceEntry, FinanceInvoice, FinanceModulrPaymentRequest, FinanceStandingOrder(FinanceStatementEntry), GDPRConsentItemValue, GDPRHistoricConsentItemValue, Notes, UserCRM, UserCRMTimeline
- SalesOffer "Offers" > DocumentLinkBase, Documents, SalesOfferNote
- SalesPartExchange "Part Exchange" > FinanceSalesPartExchangeAssociatedTransactions, SalesAgent, SalesPartExchangeDeveloper, SalesPartExchangeNote, SalesPartExchangeValuation(SalesPartExchangeValuationNote)
- SalesProgressionItemResult "Todo List" > DocumentLinkBase, Documents
- SalesPropertyMatcher "Properties for Sale"
- SalesRepossession "Repossessions" > FinanceSalesRepossessionAssociatedTransactions, SalesRepossessionNote, SalesRepossessionValuations
- SalesSolicitor "Solicitors" > Contact, CredasAMLCheck(CredasAMLNote, Document), CredasAMLCheckV2(CredasAMLNoteV2, Document), DocumentLinkBase, Documents, ElectronicSignEnvelope(ElectronicSignRecipient), FinanceEntry, FinanceInvoice, FinanceModulrPaymentRequest, FinanceStandingOrder(FinanceStatementEntry), GDPRConsentItemValue, GDPRHistoricConsentItemValue, Notes, UserCRM, UserCRMTimeline
- SalesVendor "Vendors" > Contact, CredasAMLCheck(CredasAMLNote, Document), CredasAMLCheckV2(CredasAMLNoteV2, Document), DocumentLinkBase, Documents, ElectronicSignEnvelope(ElectronicSignRecipient), FinanceEntry, FinanceInvoice, FinanceModulrPaymentRequest, FinanceStandingOrder(FinanceStatementEntry), GDPRConsentItemValue, GDPRHistoricConsentItemValue, Notes, SalesInstruction, UserCRM, UserCRMTimeline

**Settings**
- ApplicationResource "Custom Resources"
- ApplicationUploader "Uploaders"
- Branch "Branches"
- Company "Company Settings" > CalmonyCompanyTaxResidency, CalmonyTaxCertificationEvent
- DiaryStaff
- FinanceCustomAccount "Custom Accounts" > FinanceCustomAccountBankAccess
- FinanceNRLAccount "NRL Accounts"
- FinanceNominalCode "Nominal Codes"
- Image "Email Signature Images"
- LettingsBondSchemeContractor "Deposit Scheme Auto Transfers"
- LettingsBondSchemeID "Deposit Scheme IDs"
- MasterApiKey "API Keys"
- MasterCustomEMailDomain "Custom Email Domain"
- MessagingEMailAccount "EMail Accounts"
- MessagingTextAccount "Text Accounts"
- PropertyCounty "Counties"
- RealTimeFeedQueueItemsWithError "Portal Queue Items Error"
- ReferencingDocument "Referencing Documents" > Document
- RightmoveRealtimeQueueItem "Portal Queue Items"
- SecuritySettings
- Staff > ReminderItem
- UserAudit "User Audit Report"

**SettingsObjectTypes**
- AILeadAgent "AI Sentiment Profiles"
- ActiveApplicantsAssigned "Active Applicants to Contact"
- ActiveApplicantsBranch "Active Applicants to Contact"
- ActiveApplicantsCompany "Active Applicants to Contact"
- ActiveBuyersAssigned "Active Buyers to Contact"
- ActiveBuyersBranch "Active Buyers to Contact"
- ActiveBuyersCompany "Active Buyers to Contact"
- ApplicationAgencyStatusType "Agency Status Type"
- ApplicationCustomLetterType "Custom Letter Types"
- ApplicationCustomPortalMediaType "Custom Portal Media Types"
- ApplicationDocumentCustomType "Custom Document Types"
- ApplicationEmailTemplate "Email Templates" > Documents
- ApplicationLead "Portal Leads"
- ApplicationLeadSourceType "Buyer Lead Source Types"
- ApplicationLetterEmailTemplate "Letter Email Templates"
- ApplicationNoteType "Note Types"
- ApplicationOnlineLoginWorkItem "Online Login Work Item"
- ApplicationSMSTemplate "SMS Templates"
- ApplicationUtilityAndServiceChargeType "Utility & Service Schedule Charge Types"
- ApplicationViewingType "Viewing Types"
- ApplicationWorkItem "In-Tray Work Item"
- BillingClientInvoice "Your agentOS Invoices"
- BillingClientStatement "Your agentOS Statements"
- CallsCompletedAssigned "Calls Completed"
- CallsCompletedBranch "Calls Completed"
- CallsCompletedCompany "Calls Completed"
- CallsEmailsToMakeApplicantsToContactAssigned "Applicants to Contact"
- CallsEmailsToMakeApplicantsToContactBranch "Applicants to Contact"
- CallsEmailsToMakeApplicantsToContactCompany "Applicants to Contact"
- CallsEmailsToMakeBuyersToContactAssigned "Buyers to Contact"
- CallsEmailsToMakeBuyersToContactBranch "Buyers to Contact"
- CallsEmailsToMakeBuyersToContactCompany "Buyers to Contact"
- CallsEmailsToMakeLandlordsToContactAssigned "Landlords to Contact"
- CallsEmailsToMakeLandlordsToContactBranch "Landlords to Contact"
- CallsEmailsToMakeLandlordsToContactCompany "Landlords to Contact"
- CallsEmailsToMakeOthersToContactAssigned "Other to Contact"
- CallsEmailsToMakeOthersToContactBranch "Other to Contact"
- CallsEmailsToMakeOthersToContactCompany "Other to Contact"
- CallsEmailsToMakeVendorsToContactAssigned "Vendors to Contact"
- CallsEmailsToMakeVendorsToContactBranch "Vendors to Contact"
- CallsEmailsToMakeVendorsToContactCompany "Vendors to Contact"
- CallsSkippedAssigned "Calls Skipped"
- CallsSkippedBranch "Calls Skipped"
- CallsSkippedCompany "Calls Skipped"
- CredasCheckType "AML, R2R & ID Check Types"
- CredasCheckTypeV2 "AML, R2R & ID Check Types V2"
- DataAccuracyActiveApplicantsWithNoFollowUpAssigned "Active Applicants with No Follow Up"
- DataAccuracyActiveApplicantsWithNoFollowUpBranch "Active Applicants with No Follow Up"
- DataAccuracyActiveApplicantsWithNoFollowUpCompany "Active Applicants with No Follow Up"
- DataAccuracyActiveBuyersWithNoFollowUpAssigned "Active Buyers with No Follow Up"
- DataAccuracyActiveBuyersWithNoFollowUpBranch "Active Buyers with No Follow Up"
- DataAccuracyActiveBuyersWithNoFollowUpCompany "Active Buyers with No Follow Up"
- DiaryAppointmentType "Diary Appointment Types"
- FinanceInvoiceChaseMethodType "Invoice Chase Types"
- FinanceModulrPaymentRequest "PaymentAPP& Standing Orders"
- FinancePaymentStatusFilter "Payment Status Filters"
- FinanceSalesType "Charge Types"
- FinanceStandingOrder "Manually Linked Standing Order References" > FinanceStatementEntry
- GDPRConsentItemType "GDPR Consent Item Types"
- LandlordMarketingStatusType "Landlord Marketing Status Types"
- LeadTag "Lead Tags"
- LettingsFacilityType "Special Requirement Types"
- LettingsInventoryItemType "Inventory Item Types"
- LettingsJurisdiction "Jurisdictions"
- LettingsLandlordMarketingSourceType "Landlord Marketing Source Types"
- LettingsPropertySourceType "Property Source Types"
- LettingsProspectSourceType "Applicant Source Types"
- LettingsProspectStatusType "Applicant Status Types"
- LettingsRentChaseMethodType "Rent Chase Method Types"
- LettingsService "Service Types" > LettingsTenancyAutoCharge
- LettingsTenancyAutoChargeTenancySettings "Last Charged"
- LettingsTenancyCancelType "Tenancy Cancellation Types"
- LettingsTenancyEndType "Tenancy End Types" > LettingsTenancyEndTypeReason
- LettingsTenancyExtensionType "Tenancy Extension Types"
- LettingsTenancyRentIncreaseType "Rent Increase Types"
- LettingsTenancyType "Tenancy Agreement Types"
- LettingsTenantAccountStatusType "Tenancy Account Status Types"
- MaintenanceCertificateStatusType "Certificate Status Types"
- MaintenanceCertificateType "Certificate Types"
- MaintenanceContractorType "Contractor Types"
- MaintenanceJobStatusType "Maintenance Job Status Types"
- MaintenanceJobType "Maintenance Job Types"
- PaperType "Paper Types"
- Person
- PooledAccountMemberDetails "Pooled Account Members"
- PropertyFacilityType "Facility Types"
- PropertyProgressionItem "Property Progression Checklists"
- RightmoveLeadPerson > ApplicationLeadLink, RightmoveLeadProperty
- RightmoveLeadPhoneCall
- SalesAddInstructionWorkItem "Online Sales Valuation"
- SalesInstructionFees "Fees Pipeline"
- SalesInstructionProgression "Progression & Chain"
- SalesLetsActivityFallenThroughWithdrawnLettingsAssigned "Lettings Cancelled"
- SalesLetsActivityFallenThroughWithdrawnLettingsBranch "Lettings Cancelled"
- SalesLetsActivityFallenThroughWithdrawnLettingsCompany "Lettings Cancelled"
- SalesLetsActivityFallenThroughWithdrawnSalesAssigned "Sales Fallen Through Withdrawn"
- SalesLetsActivityFallenThroughWithdrawnSalesBranch "Sales Fallen Through Withdrawn"
- SalesLetsActivityFallenThroughWithdrawnSalesCompany "Sales Fallen Through Withdrawn"
- SalesLetsActivityLetAgreedAssigned "Let Agreed Tenancies"
- SalesLetsActivityLetAgreedBranch "Let Agreed Tenancies"
- SalesLetsActivityLetAgreedCompany "Let Agreed Tenancies"
- SalesLetsActivityLettingMarketAppraisalsAssigned "Lettings Market Appraisals"
- SalesLetsActivityLettingMarketAppraisalsBranch "Lettings Market Appraisals"
- SalesLetsActivityLettingMarketAppraisalsCompany "Lettings Market Appraisals"
- SalesLetsActivitySalesMarketAppraisalsAssigned "Sales Market Appraisals"
- SalesLetsActivitySalesMarketAppraisalsBranch "Sales Market Appraisals"
- SalesLetsActivitySalesMarketAppraisalsCompany "Sales Market Appraisals"
- SalesLetsActivityTenanciesEndingRenewingAssigned "Tenancies Ending Renewing"
- SalesLetsActivityTenanciesEndingRenewingBranch "Tenancies Ending Renewing"
- SalesLetsActivityTenanciesEndingRenewingCompany "Tenancies Ending Renewing"
- SalesLetsActivityUnderOfferLettingsOffersAssigned "Lettings Offers"
- SalesLetsActivityUnderOfferLettingsOffersBranch "Lettings Offers"
- SalesLetsActivityUnderOfferLettingsOffersCompany "Lettings Offers"
- SalesLetsActivityUnderOfferSalesOffersAssigned "Sales Offers"
- SalesLetsActivityUnderOfferSalesOffersBranch "Sales Offers"
- SalesLetsActivityUnderOfferSalesOffersCompany "Sales Offers"
- SalesOfferFallenThroughReasonType
- SalesService "Sales Service Types" > SalesAutoChargeTemplate
- SalesUpdateType
- ScheduleTemplate "Payment Schedule Templates" > ScheduleTemplateItem
- UnconvertedLeadsAssigned "Unconverted Internet Leads"
- UnconvertedLeadsBranch "Unconverted Internet Leads"
- UnconvertedLeadsCompany "Unconverted Internet Leads"

**Top level**
- ExternalAppointmentRequestRightmove "Test" > ExternalAppointmentRequestPropertyLink, ExternalAppointmentRequestSalesLink, ExternalAppointmentRequestUserLink
- Home "Calmony Reports"

**Top level (no parent)**
- Home

## Actions and filters by record type (1,183 actions, 73 filters)

**AllocatedWork** filter: Branch>Branch, Staff>Staff, Types:multi, State:enum, DateFrom:date, DateTo:date
- AddAction "New Action"(Priority:enum, AllocatedTo>Staff, AllocatedBranch>Branch, Message, DueAt:date, ObjectID:oid)
- AddCall "New Call"(Priority:enum, AllocatedTo>Staff, AllocatedBranch>Branch, Message, DueAt:date, ObjectID:oid)
- AddEmail "New Email"(Priority:enum, AllocatedTo>Staff, AllocatedBranch>Branch, Message, DueAt:date, ObjectID:oid)
- AddSMS "New SMS"(Priority:enum, AllocatedTo>Staff, AllocatedBranch>Branch, Message, DueAt:date, ObjectID:oid)
- ChangeAllocatedTo "Change Allocated Staff"(NewStaff>Staff, SelectedRows:oids)
- Complete
- EditWorkItem "Schedule Work"(Priority:enum, AllocatedTo>Staff, AllocatedBranch>Branch, Message, DueAt:date, Type:enum, ObjectID:oid)
- MultiSelectComplete "Complete"(SelectedRows:oids)
- Pin(ObjectID:oid)
- RecordCall "Record Phone Call"(CallType:enum, Comments)
- SMS
- SendEmail(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, AutoCC:bool, BCCPeople:refs, UploadedFiles:enum, Subject, Message)
- SendEmailTemplate(Template:enum)
- Skip(SelectedRows:oids)

**ApplicationCRMLogin**
- RemoveSingleSignOn
- SendSingleSignOnEmail "Send Single Sign-on email"(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, Subject, Message)

**ApplicationCustomLetterType**
- QuickAddApplicationCustomLetterType "Add Custom Letter Type"(Name, DefaultContent, RecipientType:enum)

**ApplicationCustomPortalMediaType**
- Add(Name, DefaultCaption, MediaSource:enum, MediaType:enum, PortalProviders:multi)

**ApplicationCustomisedBOAuditData** filter: Start:date, End:date

**ApplicationDocumentLink**
- UnlinkDocument

**ApplicationEmailTemplate**
- Add(Branch>Branch, TemplateName, TemplateType:enum, PersonType:enum, FromDefault:enum, DefaultSubject, DefaultContent)
- ChangeTemplateName(TemplateName)
- EditDefaultContent "Edit Email Content"(DefaultContent)
- GetTags "Download Tag List Help"

**ApplicationLead** filter: Branch>Branch, FromDate:date, ToDate:date, Source:enum, Type:enum, ManagedBy>Staff, ShowArchived:bool
- AI "A.I Process"(LeadAgent>AILeadAgent)
- CreateApplicant "Convert To Applicant"
- CreateApplicantRecommended "Convert To Applicant"
- CreateBuyer "Convert To Buyer"
- CreateBuyerRecommended "Convert To Buyer"
- CreateDummyLead(Title, Forename, Surname, TelephoneNumber, EmailAddress, EmailType:int, Tenancy:enum, Instruction:enum, Comments)
- CreateLandlord "Convert To Landlord"
- CreateLandlordRecommended "Convert To Landlord"
- CreateVendor "Convert To Vendor"
- CreateVendorRecommended "Convert To Vendor"
- IgnoreLead
- MarkAsUnread

**ApplicationLeadLink**
- Unlink

**ApplicationLeadSourceType**
- QuickAddApplicationLeadSourceType "Add Lead Source Type"(Name)

**ApplicationLetter** filter: County>PropertyCounty, Branch>Branch, Staff>Staff, ShowLetters:enum, From:date, To:date
- AuthoriseLetters(SelectedRows:oids, OverrideFromEmailAddress>MessagingEMailAccount)
- AuthoriseLettersSingle "Authorise"(OverrideFromEmailAddress>MessagingEMailAccount)
- AuthoriseLettersWhistManual "Print and Post Manually"
- AuthoriseLettersWhistManualBulk "Print and Post Manually"(SelectedRows:oids)
- AuthoriseLettersWhistl "Post by Whistl"(Postage:enum)
- AuthoriseLettersWhistlBulk "Post by Whistl"(SelectedRows:oids, Postage:enum)
- AuthoriseLettersWhistlNow "Post by Whistl Now"(Postage:enum)
- AuthoriseLettersWhistlNowBulk "Post by Whistl Now"(SelectedRows:oids, Postage:enum)
- Delete
- Download "Download Letter for Editing"
- DownloadPDF(SelectedRows:oids)
- DownloadPDFTags "Download PDF TAGS - DOCS TEAM"(SelectedRows:oids)
- GuarantorAgreementChoose "Guarantor Agreement"(Tenant>LettingsTenant, Envelope>ElectronicSignEnvelope)
- GuarantorAgreementFinish(Tenant>LettingsTenant, Envelope>ElectronicSignEnvelope, Contact:enum)
- PostLetters "Mark as Posted"(SelectedRows:oids)
- PostLettersSingle "Mark as Posted"
- Resend
- ResendMulti "Resend"(SelectedRows:oids)
- SkipLetters(SelectedRows:oids)
- SkipLettersSingle "Skip"
- SkipLettersSingleWhistl "Skip"
- SkipLettersWhistlBulk "Skip"(SelectedRows:oids)
- TenantAgreementChoose "Tenancy Agreement"(Tenant>LettingsTenant, Envelope>ElectronicSignEnvelope)
- TenantAgreementFinish "Tenant Agreement"(Tenant>LettingsTenant, Envelope>ElectronicSignEnvelope, Contact:enum, CoverLetter:bool, CheckList:bool, PaymentForms:bool, Homelet:bool, GuarantorCopy:bool)
- Upload "Upload Edited Letter"(UploadedFiles:enum)

**ApplicationLetterEmailTemplate**
- Add "Add Letter Email Template"(Recipient:enum, Letter:enum, Subject, Content)

**ApplicationNoteType**
- QuickAddApplicationNoteType "Add Note Type"(Name)

**ApplicationOnlineLoginWorkItem**
- CreateLogin "Enable Login"(Person>User, LoginEmail)
- CreateLoginAndComplete "Enable Login and Complete"(Person>User, LoginEmail)
- DisableOnlineAccount "Disable Account Login"(Person>User)
- ResetOnlineAccount "Reset Account Password"(Person>User)

**ApplicationPhoneNote**
- QuickAddApplicationPhoneNote "Add Phone Call Note"(User>User, CallType:enum, Content, NoteType>ApplicationNoteType)

**ApplicationResource**
- DownloadTemplate "Download"
- RemoveTemplate "Remove"
- UploadTemplate "Upload"(UploadFiles:enum)

**ApplicationSMSTemplate**
- Add(Branch>Branch, TemplateName, TemplateType:enum, PersonType:enum, FromDefault:enum, DefaultContent:enum)
- ChangeTemplateName(TemplateName)
- GetTags "Download Tag List Help"

**ApplicationUploader**
- AddCustom "Add Using Custom Connection Settings"(Name, FeedProfider, Template:enum)
- AddExisting "Add Using Existing Connection Settings"(Name, FeedProfider, Template:enum, Ftp:enum)
- Unsubscribe "Delete"

**ApplicationUploaderBranchSettings**
- ReUploadPhotos "Re-upload Photos"
- Subscribe "Subscribe Branch"(Branch>Branch, Uploader>ApplicationUploader, FeedProfider)
- Unsubscribe "Un-Subscribe Branch"

**ApplicationUtilityAndServiceChargeType**
- QuickAddApplicationUtilityAndServiceChargeType "Add Utility and Service Charge Type"(Name, DefaultChargeDescription)

**ApplicationViewingType**
- QuickAddApplicationViewingType "Add Viewing Type"(Name)

**ApplicationWorkItem** filter: ExcludeCurrentAssigned:bool, MessageType:enum, DashboardFiltering:enum, Types:multi, AssignedTo>Staff, Branch>Branch, From:date, Until:date, ShowFromAnyBranch:bool, OnlyUnAssigned:bool, OnlyIncomplete:bool, ShowSpam:bool, OnlyRead:bool, OnlyUnread:bool, IncludeCompleted:bool
- AssigneWorkItem "Assign"(AssignTo>Branch, AssignToStaff>Staff)
- AssigneWorkItems "Assign"(SelectedRows:oids, AssignTo>Branch, AssignToStaff>Staff)
- CompleteWorkItem "Complete"
- CompleteWorkItems "Complete"(SelectedRows:oids)
- MarkReadWorkItems "Mark Read or Unread"(SelectedRows:oids, IsRead:bool)
- PrintOnlineLogin "Print"
- ReopenWorkItems "Reopen"(SelectedRows:oids, RestoreAssignedTo>Staff)
- SendEmail(MessageOID:oid, AdditionalObjectsRequiringNotes, From:enum, ToPeople:refs, CCPeople:refs, AutoCC:bool, BCCPeople:refs, UploadedFiles:enum, Subject, Message)
- SendSMSText(From:enum, ToNumbers, People:refs, Message:enum, AddChaseNote>LettingsRentChaseMethodType)
- SendUrgentSMSText(From:enum, ToNumbers, People:refs, Message:enum)
- UnreadWorkitem "Mark as Unread"

**AuditEntry** filter: Start:date, End:date, Branch>Branch, Staff>Staff, MainType:enum, SubType:enum, FirstOrdering:enum, SecondOrdering:enum

**Batch**
- DueNow "Make Due Now"

**BillingAccount** filter: AccountRef, IncludeInactive:bool
- CreateTestInvoice(InvoiceDate:date)
- QuickAddBillingAccount "Add Billing Account"(BillingCustomer>BillingCustomer, BillingAccountRef)

**BillingBranch**
- AddCalmony "Add Calmony Subscription"(ApplyFrom:date, ApplyTo:date, Tier:enum)
- AddElectronicSignature "Add Electronic Signatures"(ApplyFrom:date, ApplyTo:date, AmountPerEnvelope:num)
- AddGriffinAdditional "Add Additional Griffin Account"(ApplyFrom:date, ApplyTo:date, AmountPerAccount:num)
- AddModulrAdditional "Add Additional Modulr Account"(ApplyFrom:date, ApplyTo:date, AmountPerAccount:num)
- AddModulrPaymentRequest "Add Payment App Requests"(ApplyFrom:date, ApplyTo:date, AmountPerPaymentRequest:num)
- AddModulrSTORequest "Add Standing Order Set-up"(ApplyFrom:date, ApplyTo:date, AmountPerSTORequest:num)
- AddProductAIEmail "Add A.I. Emails"(ApplyFrom:date, ApplyTo:date, AmountPerText:num, IncludeNotLinkedToBranch:bool)
- AddProductAutoTierSubscription "Add Subscription Package - Default"(ApplyFrom:date, ApplyTo:date)
- AddProductAutoTierUsers "Add Additional Users - Default"(ApplyFrom:date, ApplyTo:date)
- AddProductCustomCharge "Add Custom Charge"(ApplyFrom:date, ApplyTo:date, ProductType>BillingProductType, ChargeType:enum, Quantity:int, AmountNet:num)
- AddProductPackagePortal "Add Portals Package"(ApplyFrom:date, ApplyTo:date, PackageAmount:num, PortalsIncluded:int, ExtraPortalAmount:num)
- AddProductPackageUsers "Add Custom Users Package"(ApplyFrom:date, ApplyTo:date, PackageAmount:num, UsersIncluded:int, ExtraUserAmount:num)
- AddProductPackageWebsites "Add Websites Package"(ApplyFrom:date, ApplyTo:date, PackageAmount:num, WebsitesIncluded:int, ExtraWebsiteAmount:num)
- AddProductRentPercentage "Add Rent Percentage"(ApplyFrom:date, ApplyTo:date, PercentageAmount:num)
- AddProductRentPercentageWithMinimum "Add Rent Percentage with Minimum"(ApplyFrom:date, ApplyTo:date, PercentageAmount:num, MinimumAmount:num)
- AddProductSearchCreditEquifax "Add Credit Check"(ApplyFrom:date, ApplyTo:date, AmountPerSearch:num)
- AddProductSearchLandRegistry "Add Land Registry Search"(ApplyFrom:date, ApplyTo:date, AmountPerSearch:num)
- AddProductSmsNumber "Add Sms Essendex Number"(ApplyFrom:date, ApplyTo:date, AmountPerNumber:num)
- AddProductSmsSend "Add Sms Essendex Send"(ApplyFrom:date, ApplyTo:date, AmountPerText:num, IncludeNotLinkedToBranch:bool)
- AddProductSubscription "Add Custom Subscription Package"(ApplyFrom:date, ApplyTo:date, PackageName, PackageAmount:num)

**BillingCharge**
- AdminReduceQuantity(Quantity:int)
- Delete
- DownloadBreakdown

**BillingCustomer** filter: CustomerName, IncludeInactive:bool
- AddProductAutoTierUsers "Move To Starter Tier"
- MoveToProfessional "Move To Professional Tier"
- SetCalmonyPlan(ApplicationReference, CustomerShortName, Tier, AccountName, AccountNumber, SortCode, MandateNote)

**BillingInvoice** filter: FromDate:date, ToDate:date, InvoiceTypes:enum, InvoicedFinanceOptions:enum
- ClientDownloadPDF "Download PDF"
- CreateFinanceInvoice
- CreateFinanceInvoicesMultiple "Create Finance Invoices"(SelectedRows:oids)
- DeleteFinanceInvoice "Delete Invoice"
- DownloadFinanceInvoicePDF "Download Finance Invoice"

**BillingProduct** filter: Show:enum, Branch>BillingBranch
- DeleteProduct
- DeleteProducts(SelectedRows:oids)

**BillingProductType**
- MoveProductTypeDown "Move Down"
- MoveProductTypeUp "Move Up"

**Branch**
- AuthorizeDocuSign "Authorise DocuSign"
- CreateInvoiceBranch "Invoice Multiple Landlords"(AutomaticallySendInvoiceLetter:bool, GridSelect:enum)
- ForecastManagementFees(Branch>Branch, Month:enum)
- HoldPayments(PersonOID:oid, Reason)
- ReleasePayments(PersonOID:oid)
- SetBranchEmailSignature(EmailSignatureHtml)
- SetOpeningHours(BranchToUpdate>Branch, MondayOpening:date, MondayClosing:date, MondayClosed:bool, TuesdayOpening:date, TuesdayClosing:date, TuesdayClosed:bool, WednesdayOpening:date, WednesdayClosing:date, WednesdayClosed:bool, ThursdayOpening:date, ThursdayClosing:date, ThursdayClosed:bool, FridayOpening:date, FridayClosing:date, FridayClosed:bool, SaturdayOpening:date, SaturdayClosing:date, SaturdayClosed:bool, SundayOpening:date, SundayClosing:date, SundayClosed:bool)
- UploadHTMLSignature(NewSignatureContent)
- Valuers(Branch>Branch, Days:int)

**BulkUpload**
- Delete "Delete Imported Data"
- Download
- Import
- MappingsLettingsLandlord "Map Fields"(Title:multi, Forename:multi, Middlename:multi, Surname:multi, DateOfBirth:multi, EMailAddress:multi, MobilePhone:multi, LandPhone:multi, FaxPhone:multi, Address1:multi, Address2:multi, Address3:multi, Address4:multi, Postcode:multi, GeneralNotes:multi, EMailLetters:multi, LegacyBACSReference:multi, GuaranteedRentFeeOveride:multi, LicenseNumber:multi, BulkUploadReference:multi, MapIntoNotes:bool)
- MappingsLettingsProspect "Map Fields"(Title:multi, Forename:multi, Middlename:multi, Surname:multi, EMailAddress:multi, MobilePhone:multi, FaxPhone:multi, LandPhone:multi, DateOfBirth:multi, EMailLetters:multi, Address1:multi, Address2:multi, Address3:multi, Address4:multi, Postcode:multi, ActiveFrom:multi, AlertEnabled:multi, AlertNotifyByEMail:multi, AlertNotifyByText:multi, AlertNotifyByPost:multi, AlertRentMinimum:multi, AlertRentMaximum:multi, AlertBedsMinimum:multi, AlertBedsMaximum:multi, WantSharedProperty:multi, BulkUploadReference:multi, MapIntoNotes:bool)
- MappingsLettingsTenancy "Map Fields"(InstructionIsStudentProperty:multi, ServiceType:multi, InspectionNotes:multi, InstructionAccessArrangements:multi, InstructionAccessName1:multi, InstructionAccessName2:multi, InstructionAccessName3:multi, InstructionAccessMobileNumber1:multi, InstructionAccessMobileNumber2:multi, InstructionAccessMobileNumber3:multi, StartDate:multi, FixedDate:multi, EndDate:multi, ClosedDate:multi, InstructionRentAdvertised:multi, InstructionBondRequired:multi, InstructionMinimumTenants:multi, InstructionMaximumTenants:multi, OpeningInventoryCarriedOut:multi, OpeningInventorySignedByTenant:multi, ClosingInspectionCarriedOut:multi, InstructionFurnished:multi, InstructionUtilityGas:multi, InstructionUtilityElectricity:multi, InstructionUtilityWater:multi, InstructionUtilityCouncilTax:multi, InstructionUtilityTelephone:multi, InstructionRentSchedule:multi, BulkUploadReference:multi, MapIntoNotes:bool)
- MappingsLettingsTenant "Map Fields"(Title:multi, Forename:multi, Middlename:multi, Surname:multi, DateOfBirth:multi, EMailAddress:multi, MobilePhone:multi, LandPhone:multi, FaxPhone:multi, GeneralNotes:multi, EMailLetters:multi, BulkUploadReference:multi, MapIntoNotes:bool)
- MappingsMaintnanceContractor "Map Fields"(Title:multi, Forename:multi, Middlename:multi, Surname:multi, EMailAddress:multi, MobilePhone:multi, FaxPhone:multi, LandPhone:multi, DateOfBirth:multi, EMailLetters:multi, Address1:multi, Address2:multi, Address3:multi, Address4:multi, Postcode:multi, ContractorType:multi, BulkUploadReference:multi, MapIntoNotes:bool)
- MappingsPreAssignTenant "Map Fields"(Title:multi, Forename:multi, Middlename:multi, Surname:multi, DateOfBirth:multi, EMailAddress:multi, MobilePhone:multi, LandPhone:multi, FaxPhone:multi, LegacyBACSReference:multi, GeneralNotes:multi, EMailLetters:multi, AccountName:multi, AccountNumber:multi, AccountSortCode:multi, RentAmount:multi, CollectRentByDD:multi, HeadTenant:multi, BulkUploadReference:multi, MapIntoNotes:bool)
- MappingsPropertyArea "Map Fields"(BulkUploadReference:multi, Name:multi, MapIntoNotes:bool)
- MappingsPropertyDeveloper "Map Fields"(Title:multi, Forename:multi, Middlename:multi, Surname:multi, EMailAddress:multi, MobilePhone:multi, FaxPhone:multi, LandPhone:multi, DateOfBirth:multi, EMailLetters:multi, Address1:multi, Address2:multi, Address3:multi, Address4:multi, Postcode:multi, BulkUploadReference:multi, MapIntoNotes:bool)
- MappingsPropertyOwnable "Map Fields"(BulkUploadReference:multi, Area:multi, AddressNumber:multi, Address1:multi, Address2:multi, Address3:multi, Address4:multi, Postcode:multi, PropertyOwnableType:multi, Bedrooms:multi, Description:multi, SecurityNotes:multi, GeneralNotes:multi, HasGasSupply:multi, GasMeterSerialNumber:multi, HasWaterMeter:multi, MapIntoNotes:bool)
- MappingsSalesAgent "Map Fields"(Title:multi, Forename:multi, Middlename:multi, StaffSurname:multi, StaffCompanyName:multi, EMailAddress:multi, SecondEmailAddress:multi, MobilePhone:multi, FaxPhone:multi, LandPhone:multi, DateOfBirth:multi, EMailLetters:multi, Address1:multi, Address2:multi, Address3:multi, Address4:multi, Postcode:multi, BulkUploadReference:multi, MapIntoNotes:bool)
- MappingsSalesApplicantBuyer "Map Fields"(Title:multi, Forename:multi, Middlename:multi, Surname:multi, EMailAddress:multi, MobilePhone:multi, FaxPhone:multi, LandPhone:multi, DateOfBirth:multi, EMailLetters:multi, Address1:multi, Address2:multi, Address3:multi, Address4:multi, Postcode:multi, AlertEnabled:multi, AlertNotifyByEMail:multi, AlertNotifyByText:multi, AlertNotifyByPost:multi, RequirementsNotes:multi, MaximumPrice:multi, MatchPriceMinimum:multi, MatchPriceMaximum:multi, MinimumBedrooms:multi, MinimumBathrooms:multi, MinimumEnsuites:multi, MinimumToilets:multi, MinimumReceptionRooms:multi, MinimumAcres:multi, OnlyDevelopments:multi, OnlyInvestments:multi, ProfileExpires:multi, BulkUploadReference:multi, MapIntoNotes:bool)
- MappingsSalesInstruction "Map Fields"(Vendor:multi, SecondVendor:multi, AddressNumber:multi, Address1:multi, Address2:multi, Address3:multi, Address4:multi, Postcode:multi, Country:multi, AppraisalGuidePrice:multi, SaleFeeFixed:multi, EPCCurrentEER:multi, EPCPotentialEER:multi, EPCCurrentEI:multi, EPCPotentialEI:multi, EPCReportID:multi, PropertyOwnableType:multi, Bedrooms:multi, Bathrooms:multi, BathroomsEnsuite:multi, TotalToilets:multi, ReceptionRooms:multi, Kitchens:multi, FloorArea:multi, FloorAreaUnits:multi, PlotArea:multi, PlotAreaUnits:multi, MatchPropertyType:multi, MatchPropertyStyle:multi, YearBuilt:multi, PropertyCouncilTaxBand:multi, ServiceCharge:multi, GroundRent:multi, HasGasSupply:multi, HasElectricitySupply:multi, HasWaterMeter:multi, ParkingAllocated:multi, Summary:multi, Description:multi, Directions:multi, VideoURL:multi, Price:multi, POA:multi, SaleBy:multi, Tenure:multi, SolicitorVendor:multi, SolicitorBuyer:multi, MortgageValuationDate:multi, SurveyDate:multi, DraftContractsIssued:multi, LocalSearchReceived:multi, MortgageOfferReceived:multi, ContractApproved:multi, VendorSignedContract:multi, PurchaserSignedContracts:multi, ContractsExchanged:multi, ProposedCompletionDate:multi, CompletionDate:multi, Service:multi, Negotiator:multi, MapIntoNotes:bool)
- MappingsSalesSolicitor "Map Fields"(Title:multi, Forename:multi, Middlename:multi, Surname:multi, EMailAddress:multi, MobilePhone:multi, FaxPhone:multi, LandPhone:multi, DateOfBirth:multi, EMailLetters:multi, Address1:multi, Address2:multi, Address3:multi, Address4:multi, Postcode:multi, BulkUploadReference:multi, MapIntoNotes:bool)
- MappingsSalesVendor "Map Fields"(Title:multi, Forename:multi, Middlename:multi, Surname:multi, EMailAddress:multi, MobilePhone:multi, FaxPhone:multi, LandPhone:multi, DateOfBirth:multi, EMailLetters:multi, Address1:multi, Address2:multi, Address3:multi, Address4:multi, Postcode:multi, BulkUploadReference:multi, MapIntoNotes:bool)
- QuickAddBulkUpload "Add Bulk Upload"(Branch>Branch, UploadType:enum, Title)
- Upload(FileUpload:enum)

**CalmonyAMLExemptionRequest**
- Authorise(Type:enum, Amount:num, Expiry:date)
- Decline(Reason)
- RequestAMLExemption(User>Person, Type:enum, Reason, Amount:num, UploadedFiles:enum)
- Withdraw(Reason)

**CalmonyBankAccount**
- ChangeTaxCertificationDueDate(NewDueDate:date, Note)
- CheckStatement "Admin Check Statement Import"
- CloseAndArchiveAccount
- Disable "Disable Account"(Confirm:bool)
- DisabledAP "Disable Agent Pay Managed Account"
- Enable "Re-enable Account"
- EnableAMLGrandfatheredStatus(Branch>Branch)
- EnabledAP "Enable Agent Pay Managed Account"
- RecordTaxCertification "Record confirmation"(Note, HoldsSignedDeclaration:bool, DetailsFingerprint)
- SharePayees "Share Payees with account"(CopyTo>CalmonyBankAccount)
- SimultateMoney "AgentOS Bank - Simulate Money In"(PayingFrom>Person, Amount:num, Reference)
- StatementExport "Download Statement Export"(FromDate:date, ToDate:date)

**CalmonyBulkPayment**
- Cancel
- CancelFuture "Cancel Future Authorised Payment"
- DeleteZero "Remove Zero Payments"
- DownloadBulkPayments "Download Bulk Template"
- ManualPayment "Manual Bulk Payment"(Bank>CalmonyBankAccount)
- Pay "Authorise Fast Payments"(AppCode, Future:date)
- UploadBulkPayments "Upload Calmony / Standard BACS 18 File"(FileUpload:enum)

**CalmonyBulkPaymentItem**
- Authorise "Authorise Fast Payments"(SelectedRows:oids, AppCode, Future:date)
- Cancel
- DeletePayment "Delete"
- EditPayment "Edit"(Bulk>CalmonyBulkPayment, Payee>CalmonyPayee, AccountName, AccountNumber, SortCode, PaymentReference, AmountPounds:num)
- ManualPayment "Add"(Bulk>CalmonyBulkPayment, Payee>CalmonyPayee, AccountName, AccountNumber, SortCode, PaymentReference, AmountPounds:num)
- Pay "Authorise Fast Payment"(AppCode, Future:date)
- Retry "Retry Failed Payment"

**CalmonyConnectorTransaction** filter: BankAccount>FinanceBankAccount, From:date, To:date

**CalmonyFundsForward** filter: BankAccount>CalmonyBankAccount, From:date, To:date
- Authorise(AppCode)
- PutOffHold "Off Hold"
- PutOnHold "On Hold"

**CalmonyPayee** filter: Account>CalmonyBankAccount, IncludeAllAccounts:bool, IncludeUnknown:bool
- CalmonyPayeeType "Change Payee Type"(Type:enum)
- LinkPayee "Linked Accounts - Link Additional"(Account>CalmonyBankAccount)
- LinkPayeeAll "Linked Accounts - Link to All Accounts"
- LinkPayeeUndo "Linked Accounts - Unlink Account"(Account>CalmonyBankAccount)

**CalmonyPayment** filter: BankAccount>CalmonyBankAccount, AuthorisedBy>CalmonyPaymentStaffAccess, State:enum, From:date, To:date
- DualAuthorise "Authorise"(SelectedRows:oids, AppCode)
- DualAuthoriseDecline "Decline"(SelectedRows:oids)
- RefreshStatus "Refresh Payment Status"
- Retry
- RetryRefreshBank "Refresh Bank Details & Retry"
- SetGriffinID "Set Griffin Payment ID"(GriffinPaymentID)

**CalmonyPaymentStaffAccess**
- GrantAccess(Staff>Staff, Bank>CalmonyBankAccount, AccessLevel:enum, All:bool)
- SetupAuthApp "Setup 2FA Authenticator App"(ConfirmPassword)
- WithdrawAccess(AllAccounts:bool)

**Company**
- AddCalmonyUsers(Users)
- AddStaff "Add User"(Forename, Middlename, Surname, Branch>Branch, Password)
- AgentIntelligenceActionRedirect "Apply action to"(ApplyTo:refs, TheExecuteMethod, UserInput, BoClassID:enum, Helper:enum, EncodedFiles)
- AgentIntelligenceActionRedirectPassThrough "Apply action to"(TheTargetOID, TheExecuteMethod, UserInput, BoClassID:enum, Helper:enum, EncodedFiles)
- AttachStoredDocumentToEmail(ParentMessageID:oid, Person>Person, Property>PropertyOwnable, SalesInstruction>SalesInstruction, Tenancy>LettingsTenancy, MaintenanceJob>MaintenanceJob, MaintenanceCertificate>MaintenanceCertificate, SalesOffer>SalesOffer)
- AttachStoredDocumentToEmailDisplayAndAdd(ParentMessageID:oid, GridSelect:enum)
- BillingDDDownload
- BillingDDUpload(FileUpload:enum)
- CalmonyCustomerStatus(ApplicationReference)
- ChangeDrawDown "Change Sales Draw Down Method"(Confirm:bool)
- CompanyName "Change Company / Marketing Name"(CompanyName, MarketingName)
- CreateCompany "Create New Company"(Country:enum, ShortName, FullClientName, MarketingName)
- CreateInvoice "Invoice Multiple Landlords"(Branch>Branch)
- CriticalData "Critical Data XML"
- ExpireCompany "Set Company Expiry"(Expire:date)
- FindLegalPerson "Find Calmony Legal Person"(Id)
- ImportSalesInstruction "Rightmove Import"(Branch>Branch, Url, ImportVendor:bool, AdvertiseInstruction:bool)
- ImportTenancy "Rightmove Import"(Branch>Branch, Url, ImportVendor:bool, AdvertiseInstruction:bool)
- JournalTransfer(Desc, NominalCode>FinanceNominalCode, CompanyGridSelect:enum)
- JournalTransferClosed(Desc, NominalCode>FinanceNominalCode, CompanyGridSelect:enum)
- JournalTransferRows "Journal Transfer - Rows"(Desc, NominalCode>FinanceNominalCode, Rows:list)
- LPSFileUpload(DownloadID:enum)
- LinkGriffinCustomer(ApplicationReference, GriffinLegalPerson, Live:bool, DecisionDate:date, LegalEntityType, EntityClassification, BusinessSize, RiskRating, SicCode, IsPropertyAgent:bool, CmpProtectionScheme, GriffinReliance:bool, TaxResidencies, UsCitizen:bool, DateOfBirth:date, EnableCalmony:bool)
- ListGriffinWorkflows
- MyDepositsFileUpload(DownloadID:enum)
- PropertyList "Print Property List"(County>PropertyCounty, Branch>Branch, Area>PropertyArea, PropertyType:enum, NoBedrooms:int, TenantType:enum, ServiceType>LettingsService, Furnished:enum, SpecialRequirements>LettingsFacilityType, RoomInProperty:bool, OnlyStudentProperties:bool, RenMin:num, RentMax:num, Collected:enum, AvailableFrom:date, MinDays:int, IncludeLetAgreed:enum, OrderBy:enum, MaximumIncluded:int, ShowAppointments:bool, ShowEPCFigures:bool, ShowHeader:bool, ShowPropertyNumbers:bool, Layout:enum)
- ResyncGriffinClaims "Resync and Re-verify with Griffin"
- RetrieveClicDataRecords "Import from ClicData"(Record:enum)
- SafeDepositsFileUpload(DownloadID:enum)
- SetCompanyEmailSignature(EmailSignatureHtml)
- SetSanctionCheckPeopleTypes(PersonTypes:list)
- SetUpCalmonyCustomer(ApplicationReference, LegalName, MarketingName, CompanyNumber, AddressLine1, AddressLine2, Town, County, Postcode, BranchPhone, BranchEmail, AdminFirstName, AdminSurname, AdminEmail, AdminMobile)
- ShowGriffinVerificationProfiles
- SubmitMaintenanceInvoice(Branch>Branch, Contractor>MaintenanceContractor, Property>PropertyStructure, Instruction>SalesInstruction, Job>MaintenanceJob, JobNumber:int, Amount:num, Description:enum, Source:enum, EncodedFiles)
- TDSFileUpload(DownloadID:enum, MarkAsUploaded:bool, IncludeAlreadyUploaded:bool)
- UpdateCompanyNameInGriffin(Name)
- UploadHTMLSignature(NewSignatureContent)
- WriteLetter "Write a Letter"(Recipient>Person)

**Contact**
- AddContact(Person>Person, ContactType:enum)
- ContactForm "New Contact"(ContactType:enum, Title, Forename, Middlename, Surname, Organisationname, Address1, Address2, Address3, Address4, Postcode, Country:enum, ValidFrom:date, ValidTo:date, LandPhone, LandPhoneIsPrivate:bool, MobilePhone, MobilePhoneIsPrivate:bool, Email, GeneralNotes, Person>Person)
- DeleteContact
- EditContact(ContactType:enum, Title, Forename, Middlename, Surname, Organisationname, Address1, Address2, Address3, Address4, Postcode, Country:enum, ValidFrom:date, ValidTo:date, LandPhone, LandPhoneIsPrivate:bool, MobilePhone, MobilePhoneIsPrivate:bool, Email, GeneralNotes, Person>Person)
- PostGuarantorAgreement(Envelope>ElectronicSignEnvelope)
- PrintGuarantorAgreement
- SendEmail(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, AutoCC:bool, BCCPeople:refs, UploadedFiles:enum, Subject, Message)

**CredasAMLCheck** filter: Staff>Staff, CheckType>CredasCheckType, CheckStatus:enum, Branch>Branch, FromDate:date, ToDate:date
- CancelCheck "Cancel"
- DownloadAMLCheckPDFExport "Download Report"
- InvalidateCheck "Invalidate"(Reason)
- OpenAMLRecord(UniqueCheckReference)
- RefreshAMLCheck
- ResendAMLCheck(CheckType:enum, EmailTemplate:enum, SmsTemplate:enum)
- ResendAMLCheckProcess "Resend AML Check"(CheckType>CredasCheckType, EmailTemplate>ApplicationEmailTemplate, SmsTemplate>ApplicationSMSTemplate, From:enum, EmailTemplateSubject, EmailTemplateContent, SmsTemplateContent)

**CredasAMLCheckV2** filter: Staff>Staff, CheckType>CredasCheckTypeV2, ProcessStatus:enum, EntityApprovalStatus:enum, Branch>Branch, FromDate:date, ToDate:date
- ApproveCredasCheck "Approve Check"
- CancelCheck "Cancel"
- DownloadAMLCheckPDFExport "Download Report"
- InvalidateCheck "Invalidate"(Reason)
- OpenAMLRecord(UniqueCheckReference)
- RefreshAMLCheck
- RejectCredasCheck "Reject Check"
- ResendAMLCheck(CheckType:enum, EmailTemplate:enum, SmsTemplate:enum)
- ResendAMLCheckProcess "Resend AML Check"(CheckType>CredasCheckTypeV2, EmailTemplate>ApplicationEmailTemplate, SmsTemplate>ApplicationSMSTemplate, From:enum, EmailTemplateSubject, EmailTemplateContent, SmsTemplateContent)
- SendDocumentToCredas(StoredDocument:enum)

**CredasAMLNote**
- QuickAddCredasAMLNote "Add Credas AML Note"(User>User, Content, NoteType>ApplicationNoteType, Check>CredasAMLCheck)

**CredasAMLNoteV2**
- QuickAddCredasAMLNoteV2 "Add Credas AML Note V2"(User>User, Content, NoteType>ApplicationNoteType, Check>CredasAMLCheckV2)

**CredasCheckType**
- AddCheckType "Add"(Name, PersonType:enum, Branch>Branch, BaseType:enum, IdVerification:bool, StandardChecks:bool, InternationalSanctionsPEP:bool, CreditStatus:bool, BankAccountCheck:bool, OwnershipCheck:bool)
- UpdatedRequiredChecks "Update Required Checks"(BaseType:enum, IdVerification:bool, StandardChecks:bool, InternationalSanctionsPEP:bool, CreditStatus:bool, BankAccountCheck:bool, OwnershipCheck:bool)

**CredasCheckTypeV2**
- AddCheckTypeV2 "Add"(Name, PersonType:enum, BaseJourneyType:enum, AddressDOBMortality:bool, InternationalScreening:bool, BankAccount:bool, LandRegistry:bool, FixedJourneyOnly:bool)
- UpdateRequiredChecksV2 "Update Required Checks"(BaseJourneyType:enum, AddressDOBMortality:bool, InternationalScreening:bool, BankAccount:bool, LandRegistry:bool)

**CreditCheck** filter: Staff>Staff, CheckStatus:enum, Branch>Branch, FromDate:date, ToDate:date
- PassWithCaution(Reason)

**CreditCheckNote**
- QuickAddCreditCheckNote "Add Credit Check Note"(User>User, Content, NoteType>ApplicationNoteType, Check>CreditCheck)

**CustomCharge**
- ClearEnd "Reactivate - Clear End Date"

**CustomDocumentTemplate**
- DownloadTemplate "Download Template File"
- EditInWord "Open in Word"(Receiver:oid)
- GenerateStore "Generate & Store"(Receiver:oid)
- GetTags "Download Tag List Help"
- PostDocuments "Send to Postbag"(Receiver:oid)
- PrintDocuments "Print"(Receiver:oid)
- UploadTemplate "Upload Template File"(UploadedFiles:enum)

**DiaryAllocation**
- AddMultipleAllocations "Add Allocation Block"(Staff>Staff, AppointmentType>DiaryAppointmentType, FromDate:date, ToDate:date, Monday:bool, Tuesday:bool, Wednesday:bool, Thursday:bool, Friday:bool, Saturday:bool, Sunday:bool)
- ClearAllocations "Clear Allocation Block"(Staff>Staff, AppointmentType>DiaryAppointmentType, FromDate:date, ToDate:date)
- QuickAddDiaryAllocation "Add Diary Allocation"(Staff>Staff, AppointmentType>DiaryAppointmentType, Start:date, End:date)

**DiaryAppointment**
- AddAppointment "Quick Add Appointment"(DiaryControl:enum, ExtraComments, AppointmentType>DiaryAppointmentType, RemindMinsBefore:enum, Guests:refs, LettingsProperties:refs, SalesInstruction:refs)
- AppointmentsBetween(Branch>Branch, Staff>Staff, FromDate:date, ToDate:date, ByCreatedAt:bool, IncludeComments:bool)
- BookAppointment(Staff>Staff, Start:date, End:date, AppointmentType>DiaryAppointmentType, Subject, Comment, RemindBefore:enum, RecurrenceType:enum, Recurrence:int, Properties, Instructions, Guests)
- CancelAppointment(Reason, NoShow:bool, ExpectedRID:int)
- DeleteAppointment(AppointmentOID:oid)
- LastChange(AppointmentOID:oid)
- MakeAnOffer(OfferedBy:oid, SalesInstruction>SalesInstruction)
- PrintAppointment
- PrintStaffAppointments(Day:date, Staff>Staff)

**DiaryAppointmentType**
- QuickAddDiaryAppointmentType "Add Diary Appointment Type"(Name)

**DiaryPropertyLink**
- ArrangeAccessLetter "Arrange Access"(PropertyLink:oid, SendTo:multi, SendFrom:enum, SmsTemplate:enum, EmailTemplate:enum)
- Delete "Remove"
- LeaveFeedback(Feedback:enum)
- QuickAddDiaryPropertyLink "Add Property"(Appointment>DiaryAppointment, Property>PropertyStructure)

**DiarySalesLink**
- ArrangeAccessLetter "Arrange Access"(PropertyLink:oid, SendTo:multi, SendFrom:enum, SmsTemplate:enum, EmailTemplate:enum)
- Delete "Remove"
- LeaveFeedback(Feedback:enum)
- QuickAddDiarySalesLink "Add Sales Instruction Appointment"(Appointment>DiaryAppointment, SalesInstruction>SalesInstruction)

**DiaryUserLink**
- Add(ParentAppointment>DiaryAppointment, User>User, AutoAlertEmail:bool, AutoAlertSMS:bool)
- ConfirmAppointment(Email:bool, Sms:bool)
- Delete "Remove"

**DiaryWorkItem**
- Snooze(Snooze:enum)

**Document**
- AddNote(Note)
- Delete
- DeleteNote
- EmailDocument(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, AutoCC:bool, BCCPeople:refs, UploadedFiles:enum, Subject, Message)
- EmailDocuments "Send Documents as URL"(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, AutoCC:bool, BCCPeople:refs, Subject, Message, Files:multi, SelectedRows:oids)
- ExcludeFromInvoice "Exclude from Invoice Print"
- ExcludeFromTenancy "Exclude From Agreement"
- FullUpload(FileUpload:enum)
- IncludeInInvoice "Include In Invoice Print"
- IncludeInTenancy "Include In Agreement"
- LinkDocument(Person>Person, Property>PropertyOwnable, SalesInstruction>SalesInstruction, Tenancy>LettingsTenancy, MaintenanceJob>MaintenanceJob, MaintenanceCertificate>MaintenanceCertificate, SalesOffer>SalesOffer)
- Published "Published Status"(IsPublic:bool)
- RemoveDocumentAccessTimeOut "Remove Public Link Expiry"
- RemoveFromPortals "Remove from Portal"
- SetDocumentAccessTimeOut "Set Public Link Expiry"(AccessTimeout:date)
- SetDocumentType(DocumentType>ApplicationDocumentCustomType)
- UpdateDocumentAccessTimeOut "Update Public Link Expiry"(AccessTimeout:date)
- Upload(FileUpload:enum)
- UploadExternal "Attach External Document"(ParentOID:oid, Url)
- UploadToPortals "Upload to Portal"(MediaType>ApplicationCustomPortalMediaType)

**DocumentDistribution**
- ApproveDistribution
- ApproveSelectedDistributions "Approve Selected"(SelectedRows:oids)
- CancelDistribution

**DocumentDistributionItem**

**ElectronicSignDocument**
- CustomDocument "Custom Document Template"(Envelope>ElectronicSignEnvelope, Document>CustomDocumentTemplate)
- Delete
- TenantAgreementChoose "Tenant Agreement"(Tenant>LettingsTenant, Envelope>ElectronicSignEnvelope)
- TenantAgreementFinish "Tenant Agreement"(Tenant>LettingsTenant, Envelope>ElectronicSignEnvelope, Contact:enum, CoverLetter:bool, CheckList:bool, PaymentForms:bool, Homelet:bool, GuarantorCopy:bool)
- Upload "Upload Documents to Sign"(FileUpload:enum)

**ElectronicSignEnvelope** filter: Branch>Branch, Staff>Staff, Tenancy>LettingsTenancy, Instruction>SalesInstruction, User>User, From:date, State:enum
- AddFromPerson(Person>User)
- AddFromSales "Add From Sales Property"(Property>SalesInstruction)
- AddFromTenancy(Tenancy>LettingsTenancy)
- CancelEnvelope
- ChaseEnvelope
- Delete(Reason)
- DownloadPDF "Download Signing Certificate"
- ExpireEnvelope
- QuickAddElectronicSignEnvelope "Add Envelope"(Tenancy>LettingsTenancy, User>User, Instruction>SalesInstruction)
- ReOpen "Re-open Envelope"(Reason)
- SentOutSign "Send out for Signing"
- SetEnvelopeState(NewState:enum)

**ElectronicSignNote**
- QuickAddElectronicSignNote "Add Electronic Signature Note"(User>User, Envelope>ElectronicSignEnvelope, Content, NoteType>ApplicationNoteType)

**ElectronicSignRecipient**
- AddGuarantorRecipientChoose "Add Recipient From Guarantor"(EnvelopeOID:oid, Tenant>LettingsTenant, Type:enum)
- AddGuarantorRecipientFinish(EnvelopeOID:oid, Tenant>LettingsTenant, Type:enum, Contact:enum)
- AddManualRecipient "Manual Recipient"(Name, Email, Mobile, Type:enum, PersonType:enum, Envelope>ElectronicSignEnvelope)
- AddUserRecipient "Add Recipient From Person"(Person>User, Type:enum, Envelope>ElectronicSignEnvelope)
- Delete
- OrderRecipients "Re-Order Recipients"(OrderRecipients:enum)

**EventCalmony** filter: FromDate:date, ToDate:date, Type:enum

**ExportableConfig**
- BuildPackage "Export Package"(SelectedRows:oids, Name)
- Import "Install Package"(FileUpload:enum)

**ExternalAppointmentRequest** filter: RequestSource:enum, RequestState:enum, Branch>Branch, StartDate:date, EndDate:date, ConvertedToAppointment:bool
- Authorise "Confirm Request"
- ConfirmRequest "Confirm Into Diary"(Staff>Staff, CreateProspect:bool, CreateBuyer:bool)

**ExternalAppointmentRequestPropertyLink**
- QuickAddExternalAppointmentRequestPropertyLink "Add Property"(ExternalAppointmentRequest>ExternalAppointmentRequest, Property>PropertyStructure)

**ExternalAppointmentRequestRightmove**
- AuthoriseRightmove "Confirm Request"(Staff>Staff, CreateProspect:bool, CreateBuyer:bool)
- ConvertToAppointment

**ExternalAppointmentRequestSalesLink**
- QuickAddExternalAppointmentRequestSalesLink "Add Sales Instruction Appointment Request"(ExternalAppointmentRequest>ExternalAppointmentRequest, SalesInstruction>SalesInstruction)

**ExternalAppointmentRequestUserLink**
- Authorise "Confirm Recommendation"
- QuickAddExternalAppointmentRequestUserLink "Add User Appointment Request"(ExternalAppointmentRequest>ExternalAppointmentRequest, User>User)
- Reject "Reject Recommendation"

**FinanceAutoTransfer** filter: Branch>Branch, Property>PropertyOwnable, Type:enum, ExpiredTransfers:bool
- QuickAddFinanceAutoTransfer "Add Auto Transfer"(Amount:num, Description:enum, Recurrence:int, Schedule:enum, NextTransfer:date, LastTransfer:date, PersonFrom>Person, PersonTo>Person)

**FinanceBankAccount**
- BankOpenBusinessAccount "Open Calmony Business Account (Griffin)"(Name, Agree:bool)
- BankOpenClientAccount "Open Calmony Client Bank Account (Griffin)"(Name, Agree:bool)
- BankOpenTenantBondAccount "Open Calmony Tenant Bond Bank Account (Griffin)"(Name)
- ConsentCalmonyApply "Consent to Calmony Apply"(ApplicationReference)
- Default "Use as Default Account"(Confirm:bool)
- DrawDownNRL(State:enum, DrawDownMonth:enum, PaymentType:enum, Invoicing:enum, ChequeNo, Desc, CompanyGridSelect:enum)
- DrawDownNRLModulr "Draw Down NRL - Fast Payment"(State:enum, DrawDownMonth:enum, Invoicing:enum, Desc, AppCode, CompanyGridSelect:enum)
- DrawDownSales(State:enum, DrawDownMonth:enum, PaymentType:enum, Invoicing:enum, ChequeNo, Desc, CompanyGridSelect:enum)
- DrawDownSalesModulr "Draw Down Sales - Fast Payment"(State:enum, DrawDownMonth:enum, Invoicing:enum, Desc, AppCode, CompanyGridSelect:enum)
- FindAccountOwnerInAgentOS "Find Account Details in agentOS"(AccountNumber, SortCode)
- FindPaymentRequests "Find Payment Request in agentOS"(Date:date, Amount:num)
- GetLiveBalance "Check Live Avaiable Balance"
- ImportCalmonyAccount(ImportType:enum, AccountID, MakeDefault:bool)
- LockDown "Lock Statement History"(Lockdown:date)
- OpenBankingAccountsToLink "Open Banking - Accounts to Link"
- OpenBankingAuthoriseUrl "Open Banking - Consent Link"
- OpenBankingDownloadJSON "Open Banking - Download Open Banking JSON"
- OpenBankingLink1 "Link to Open Banking"
- OpenBankingLink2 "Link to Open Banking 2nd"(Account:enum, Start:date)
- OpenBankingLinkAccount "Open Banking - Link Account"(Account:int, Start:date)
- OpenBankingRefresh "Open Banking - Refresh Transactions"
- OpenBankingRenew "Open Banking - Renew Authorisation"
- OpenBankingUnlink "Unlink Open Banking"(Unlink:bool)
- OpenCalmonyAccount
- OpenClientAccount "Open Calmony Client Account (Modulr)"(Name, Agree:bool)
- OpenClientAccountHolder "Open Calmony Client Account"
- OpenOFSIOnlyAccount "Open Calmony OFSI Only Account"(Name)
- OpenTenantBondAccount "Open Calmony Tenant Bond Account (Modulr)"(Name)
- OpenTenantBondAccountHolder "Open Calmony Tenant Bond Account"
- PayPeople "Make a Payment"(PaymentType:enum, Invoicing:enum, ChequeNo, Desc, CompanyGridSelect:enum, Invoices:bool)
- UnreconciledItems(Date:date)

**FinanceBankCardsItem** filter: Branch>Branch, From:date, To:date
- BankCards "Bank Debit / Credit Cards"(SelectedRows:oids, BankAccount>FinanceBankAccount, Desc)
- DeleteBankCardEntry "Delete Payment"(SelectedRows:oids)
- Total "Total Selected Payments"(SelectedRows:oids)

**FinanceBankCashChequeItem** filter: Branch>Branch, From:date, To:date
- BankCashCheque "Make a Bank Deposit"(SelectedRows:oids, BankAccount>FinanceBankAccount, Desc)
- BankExternalPayout "Make an External Payout Deposit"(SelectedRows:oids, BankAccount>FinanceBankAccount, Reference, Desc, PayoutAmount:num, Fees:num, FeesAccount)
- BankExternalPayoutOptions "Make an External Payout Deposit - Fees Accounts"(BankAccount>FinanceBankAccount)
- DeleteBankCardEntry "Delete Payment"(SelectedRows:oids)
- Total "Total Selected Payments"(SelectedRows:oids)

**FinanceBankDetails**
- CheckBank "Confirm Bank Account Owner"
- CheckBankFix "Update Bank Account Owner"
- SetAccountDetails(AccountName, AccountNumber, AccountSort, AccountType:enum)

**FinanceContractorInvoiceDeductionPayment** filter: Branch>Branch, State:enum, From:date, To:date
- MarkPaid "Mark as Already Paid"
- MarkUnPaid "Un-Mark as Paid"
- PayContractor "Pay Contractors"(SelectedRows:oids, BankAccount>FinanceBankAccount, PaymentType:enum, Invoicing:enum, ChequeNo, Desc, Invoices:bool)
- PayContractorModulr "Pay Contractors - Fast Payment"(SelectedRows:oids, BankAccount>CalmonyBankAccount, Invoicing:enum, Desc, AppCode)

**FinanceDrawDownPaidSalesItem** filter: InvoicesUpToDate:date
- DrawDownPaidSales(SelectedRows:oids, InvoicesUpTo:date, BankAccount>FinanceBankAccount, PaymentType:enum, Invoicing:enum, ChequeNo, Desc)
- DrawDownPaidSalesModulr "Draw Down Paid Sales - Fast Payment"(SelectedRows:oids, InvoicesUpTo:date, BankAccount>FinanceBankAccount, Invoicing:enum, Desc, AppCode)
- ExportPaid "Export Paid Sales"(InvoicesUpTo:date, SelectedRows:oids)
- ExportPaidXero "Export Paid Sales - Xero"(InvoicesUpTo:date, SelectedRows:oids)
- ExportUnpaid "Export Unpaid Sales"(InvoicesUpTo:date, SelectedRows:oids)

**FinanceEntry** filter: AccountTypes:multi, Branch>Branch, Person>Person, SalesTypeFilter:enum, SalesType>FinanceSalesType, Authorised:enum, Service>LettingsService, Property>PropertyStructure, Instruction>SalesInstruction, From:date, To:date, ActivityNumber:int
- Contra(Reason)
- FixVAT "Fix missing VAT on charge"
- RequestSinglePaymentFinanceEntryCRUD(Person>Person, Bank>FinanceBankAccount, GeneralAmount:num, GeneralDescription, AmountBondOutstanding:num, AmountRentOutstanding:num)

**FinanceInvoice** filter: Branch>Branch, From:date, To:date
- ApplyCharge(ChargeExVAT:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date)
- ApplyRefund(RefundExVAT:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date)
- BulkChase(SelectedRows:oids, Type:multi)
- ChaseEmail "Send Invoice Chase Email"(Type:multi)
- ChaseTelephone "Record Telephone Call"(Type:multi, Reason)
- MarkAsPaid
- RequestSinglePaymentInvoiceCRUD(Person>Person, Bank>FinanceBankAccount, GeneralAmount:num, GeneralDescription, AmountBondOutstanding:num, AmountRentOutstanding:num)
- SendChaseLetter(Type:multi)
- TakePayment "Take a Payment"(Account>FinanceBankAccount, Type:enum, Amount:num, Desc)

**FinanceModulrPaymentRequest** filter: SystemGeneratedRequestsOnly:bool, BankAccount>FinanceBankAccount, Branch>Branch, Person>Person, Tenancy>LettingsTenancy, State:enum, From:date, To:date, ShowOneOff:bool, ShowSTO:bool, ShowIncomplete:bool
- Cancel "Cancel Request"
- CancelPaymentRequests(SelectedRows:oids)
- DownloadBulkPayments "Example Bulk Standing Order"
- RequestSTOCRUD(Person>Person, Bank>FinanceBankAccount, Type:enum, GeneralDescription, Frequency:enum, Amount:num, FirstPayment:date, LastPayment:date)
- RequestSTOTenancyCRUD(Tenancy>LettingsTenancy, Tenant:enum)
- RequestSinglePaymentCRUD(Person>Person, Bank>FinanceBankAccount, GeneralAmount:num, GeneralDescription, AmountBondOutstanding:num, AmountRentOutstanding:num)
- RequestSinglePaymentTenancyCRUD(Tenancy>LettingsTenancy, Tenant:enum)
- SendEmailTemplate(Template:enum)
- SendLink "Send Request App Link"(Sms:bool, SmsFrom:enum, SmsMessage:enum, Email:bool, FromEmail:enum, Subject, EmailMessage)
- ToggleAutoSendByEmail(SelectedRows:oids)
- UploadBulkPayments "Upload Bulk Standing Order"(FileUpload:enum)

**FinanceOpenBankingPayment** filter: BankAccount>FinanceBankAccount, State:enum, From:date, To:date
- Authorise "Authorise with Bank"(Payment:oid)
- RefreshStatus "Refresh Payment Status"

**FinancePayPeopleCreditItem** filter: Account>FinanceBankAccount, ShowType:enum, Branch>Branch, Status:multi, IncludeUnauth:bool, AgentPay:enum
- PayPeopleCredit "Pay People in Credit"(SelectedRows:oids, BankAccount>FinanceBankAccount, PaymentType:enum, Invoicing:enum, ChequeNo, Desc, Invoices:bool)
- PayPeopleCreditExport "Export People in Credit"(BankAccount>FinanceBankAccount, ShowType:enum, Branch>Branch, Status:multi, IncludeUnauth:bool, AgentPay:enum)
- PayPeopleCreditModulr "Pay People in Credit - Fast Payment"(SelectedRows:oids, BankAccount>CalmonyBankAccount, Invoicing:enum, Desc, AppCode)
- PayPeopleOpenBanking "Make Open Banking Payment"(BankAccount>FinanceBankAccount, Invoicing:enum, Desc, Amount:num)

**FinancePayment** filter: BankAccount>FinanceBankAccount, From:date, To:date, Amount:num, ChequeNumber, State:enum
- AdjustOnline "Adjust Payment"(Desc, Amount:num)
- BACSExport
- CardPayingInSlip "Card Slip"
- Combine(SelectedRows:oids)
- DDExport
- Delete
- PayingInSlip
- Print "Print Payments"
- Split(SelectedRows:oids)

**FinancePaymentItem**
- Call "Call Direct Debits"(SelectedRows:oids, BankAccount>FinanceBankAccount, Desc)
- Delete

**FinanceStandingOrder**
- Cancel

**FinanceStatementEntry** filter: BankAccount>FinanceBankAccount, State:enum, From:date, To:date
- AdministratorDeleteEntry "Administrator Delete"
- AdministratorLinkFundsForwardPayment "Administrator Link to Funds Forward Payment"
- AdministratorUndoPosting
- Combine(SelectedRows:oids)
- CompleteFundsForward "Complete the Funds Forwarding"
- DeleteEntry "Delete"
- FindMatchingBankDetails "Find Person Bank Details"
- FindMatchingPersonName "Find Person by Name"
- FindPaymentRequestReference "Find Payment Request Details"
- FixTimeStamp
- LinkOnce "Link as Once Only Person Electronic Payment"(Person>Person)
- LinkPaymentDeposit "Link as Payment or Deposit"(GridSelect:enum)
- LinkPaymentRequest "Link as Payment Request"(PaymentRequestID)
- LinkPersonToPaymentRequest "Link App Payment to Person"(Person>Person)
- LinkRepeat "Link as Repeat Person Electronic Payment"(Person>Person)
- LinkSpecial "Link to Special Account"(ToAccount:enum)
- LinkSpecialOptions "Link to Special Account - Options"
- ManualEntry(Account>FinanceBankAccount, EntryDate:date, Reference, Amount:num)
- MarkAsCalmonyInterest "Mark as Bank Transaction"
- Post(SelectedRows:oids)
- PostEntry "Post"
- PostEntryLandlordInvoices "Post - Pay Invoices / Deductions"(GridSelect:enum)
- ReturnFunds "Return Funds to Sender"(AccessCode)
- ReturnFundsFundsForward "Return Funds to Sender"(AccessCode)
- SaveDetails "Save Person Bank Details"(Person>Person, Type:enum)
- SplitEntry "Split"(Amount:num)
- Unlink
- UpdatePaymentRequestReference "Update Payment Request Details"(Reference, SkipAmount:bool)
- Upload(FileUpload:enum)
- UploadBarclaycard "Post - Auto Rec Barclaycard Upload"(FileUpload:enum)

**FinanceTransaction**
- Adjust(Desc, Amount:num)
- AdjustDD "Adjust"(Desc, Amount:num)
- Delete

**GDPRConsentItemType**
- QuickAddGDPRConsentItemType "Add GDPR Consent Item"(Question, ApplyTo:enum, SystemType:enum)
- Remove

**GDPRConsentItemValue**
- RecordConsent "UPDATE CONSENT"(Parent:oid, Given:enum, Answers:enum, Notes)

**GDPRExportRequest**
- GDPRExport "Begin Export Request"(Person>User, Confirm:bool)
- GDPRExportDownload "Download"

**Image**
- DeleteEntry "Delete"
- Download
- Upload "Upload Signature Image"(FileUpload:enum)

**LRLandlordLookupResult** filter: Branch>Branch, Staff>Staff, HouseNo, Postcode, Month:enum, Link:enum, Street, Owner
- AddressFinder(BuildingNumber, BuildingName, Street, City, Postcode)
- AddressFinderChoose "Address Finder - Choose Property"(TitleIDs:enum, BuildingNumber, BuildingName, Street, City, Postcode)
- ApplicantSearch "Applicant Address"(Applicant>LettingsProspect)
- NewSearch "Manual Search"(BuildingNumber, BuildingName, Street, City, Postcode, Property>PropertyOwnable, SalesInstruction>SalesInstruction)
- Print "Print Land Registry PDF"
- PropertySearch "Existing Property"(Property>PropertyOwnable, SalesInstruction>SalesInstruction)
- SearchChooseAddress "Perform Search - Confirm Property"(TitleIDs:enum, BuildingNumber, BuildingName, Street, City, Postcode, Property>PropertyOwnable, SalesInstruction>SalesInstruction)
- TenantSearch "Tenant Address"(Tenant>LettingsTenant)
- UPRNAddressFinder "Find Address and UPRN"(Postcode, AddressQuery)
- UPRNAddressFinderChoose "Find Address and UPRN - Choose Address"(AddressChoice:enum, Candidates)

**LRLandlordLookupResultOwner**
- LinkToLandlord(Landlord>LettingsLandlord)
- LinkToNewLandlord "Create New Landlord"
- Unlink

**LetterToContactMapping**
- QuickAddLetterToContactMapping "Add Letter Recipients"(Person>Person, Contact>Contact, LetterToContactMappingType:enum)

**LettingsAddTenancyWorkItem**
- ImportProperty

**LettingsApplicantWorkItem**
- AddApplicationContact(ContactType:enum, Title, Forename, Surname, OrganisationName, Address1, Address2, Address3, Address4, Postcode, Country:enum, EmailAddress, MobilePhone, LandPhone, GeneralNotes, ValidFrom:date, ValidTo:date)
- AddApplicationDocument(DocumentType:enum)
- CreateTenant(Tenancy>LettingsTenancy, EmailLetters:bool, SendTheTenantAppInvite:bool)
- DiscardApplication
- ReleaseApplication

**LettingsAssociatedAgent**
- QuickAddLettingsAssociatedAgent "Add Lettings Associated Agent"(Agent>SalesAgent, Contractor>MaintenanceContractor, Tenancy>LettingsTenancy, Status:enum, Notes)

**LettingsBondSchemeContractor**
- QuickAddLettingsBondSchemeContractor "Add Deposit Scheme Auto Transfer"(Branch>Branch, Contractor>MaintenanceContractor, Scheme:enum)

**LettingsBondSchemeID**
- AddSchemeID(Parent, Scheme:enum, ID)
- DeleteSchemeID "Delete"
- QuickAddLettingsBondSchemeID "Add Deposit Scheme ID"(Branch>Branch, Person>Person, Scheme:enum, ID)

**LettingsClosingInspectionItem**
- AddMaintenanceJob "Quick Add Maintenance Job"(JobType>MaintenanceJobType, Status>MaintenanceJobStatusType, Priority:enum, AccessWithKeys:bool, Desc)
- QuickAddLettingsClosingInspectionItem "Add Closing Inspection Outcome"(Tenancy>LettingsTenancy, Room>PropertyRoom, Outcome)

**LettingsCondition**
- QuickAddLettingsCondition "Add Tenancy Special Condition"(Tenancy>LettingsTenancy, Condition)

**LettingsDepositDisputeItem**
- Adjust "Adjust Claim"(ClaimedAmount:num, Description:enum)
- Cancel "Cancel Item"
- Close
- MarkResolved "Mark as Resolved"
- QuickAddLettingsDepositDisputeItem "Add Dispute Item"(Tenancy>LettingsTenancy, Tenant>LettingsTenant, Type:enum, AmountClaimed:num, Description:enum)
- SetAction "Set / Clear Next Action"(NextAction:date)
- TenantAgrees(Amount:num)
- TenantDisputes(Amount:num)

**LettingsDepositNote**
- QuickAddLettingsDepositNote "Add Deposit Note"(Tenancy>LettingsTenancy, Tenant>LettingsTenant, Content, NoteType>ApplicationNoteType)

**LettingsFacility**
- QuickAddLettingsFacility "Add Tenancy Special Requirement"(Tenancy>LettingsTenancy, Type>LettingsFacilityType, Comment)

**LettingsFacilityType**
- QuickAddLettingsFacilityType "Add Tenancy Special Requirement Type"(Name)

**LettingsFee**
- Reset "Reset Fee"(PropertyOID:oid, ApplyFrom:date)
- SetFee "Set Management Fee"(PropertyOID:oid, ApplyFrom:date, FeeAmount:num)

**LettingsInterimInspection**
- AddMaintenanceJob "Quick Add Maintenance Job"(JobType>MaintenanceJobType, Status>MaintenanceJobStatusType, Priority:enum, AccessWithKeys:bool, Desc)
- QuickAddLettingsInterimInspection "Add Interim Inspection"(Tenancy>LettingsTenancy, Title, Outcome, Recommendation, InspectionDate:date)
- SendLandlordLetter "Post Landlord Inspection Letter"
- SendTenantLetter "Post Tenants Inspection Letter"

**LettingsInventoryItem**
- QuickAddLettingsInventoryItem "Add Inventory Item"(Tenancy>LettingsTenancy, Type>LettingsInventoryItemType, Room>PropertyRoom, Quantity:int, Comment)

**LettingsInventoryItemType**
- QuickAddLettingsInventoryItemType "Add Inventory Item Type"(Name)

**LettingsLandlord** filter: County>PropertyCounty, Branch>Branch, Forename, Surname
- Adjustfloat(FloatAmount:num)
- ApplyNRLCharge "Manual NRL Charge"(Refund:num, Property>PropertyOwnable, Account>FinanceNRLAccount)
- ApplyNRLRefund "Manual NRL Refund"(Refund:num, Property>PropertyOwnable, Account>FinanceNRLAccount)
- DeductionRefund(DeductionSince:int, Deduction:enum)
- DeductionRefundSelectSince "Maintenance Deduction Refund"(DeductionSince:enum)
- DisableOnlineBrochure
- EnableOnlineBrochure
- MaintenanceDeduction(Contractor>MaintenanceContractor, AddContractorName:bool, Amount:num, VATAmount:num, Desc, NominalCode>FinanceNominalCode, NRLExempt:bool)
- ManagementReport "Post Management Report"(FromDate:date)
- ManualFloatRefund(Amount:num)
- NRL6Report "Post NRL6 Tax Certificate"(Year:enum)
- Portfolio "Portfolio Performance Report"(FromDate:date, ToDate:date, VatEnabled:bool)
- PortfolioExtended "Portfolio Report - Extended"(FromDate:date, ToDate:date, VatEnabled:bool)
- SasReport "Post SAS Report"(Year:enum)

**LettingsLandlordMarketingSourceType**
- QuickAddLettingsLandlordMarketingSourceType "Add Landlord Marketing Source"(Name)

**LettingsNRL**
- SetNRL "Set NRL Status"(LandlordOID:oid, ApplyFrom:date, NrlApplies:bool, NRLApprovalNumber)

**LettingsOffer** filter: Branch>Branch, Staff>Staff, State:enum
- Accepted "Accept - Start Let Agreed"
- AcceptedFallenThrough "Fallen Through"
- Decline
- DeclineRevise "Revise Offer"(Amount:num, MaximumAmount:num, NumberOfTenants:int)
- QuickAddLettingsOffer "Add Offer"(Tenancy>LettingsTenancy, OfferedBy>LettingsProspect, Amount:num, MaximumOffer:num, NumberofTenants:int)
- RecordOffer(Tenancy>LettingsTenancy, Prospect>LettingsProspect, Amount:num, MaximumOffer:num, NumberOfTenants:int, TakenAt:date, Notes)
- SendEmailLandlord "Email Landlord"
- SendEmailTemplate(Template:enum)
- SendEmailTenant "Email Tenant"
- Withdraw

**LettingsProgressionItem**
- QuickAddLettingsProgressionItem "Add Item"(Service>LettingsService, ApplyToState:enum, Contents, Optional:bool, MustAddComment:bool, MustAddDocuments:bool, DueDateDays:int)

**LettingsProgressionItemResult** filter: ShowCompanyWideItems:bool, Branch>Branch, Staff>Staff, AssignedTo>Staff, S:enum, States:list, ItemType>LettingsProgressionItem
- AssignStaff(Staff>Staff)
- CompleteOnDate(Comments, CompletedOn:date)
- Completed "Mark as Completed"(Comments)
- Incomplete "Mark as Incomplete"
- QuickAddLettingsProgressionItemResult "Add Item"(Item>LettingsProgressionItem, Instruction>LettingsTenancy)

**LettingsProperty**
- PropertyOwners "Setup Property Owners"(PropertyOID:oid, FromDate:date, EqualShareHoldings:bool, LandlordGridSelect:enum)
- PropertyOwnersDelete "Delete"

**LettingsPropertySourceType**
- QuickAddLettingsPropertySourceType "Add Property Source"(Name)

**LettingsProspect** filter: County>PropertyCounty, Branch>Branch, Forename, Surname, Keywords
- CreateFromTenant "Add from Tenant"(Tenant>LettingsTenant)
- NotifyEmail "Notify by Email"(SelectedRows:oids)
- NotifyPost "Notify by Post"(SelectedRows:oids)
- NotifySingleEmail "Email Matching Properties"
- NotifySinglePost "Post Matching Properties"
- NotifySingleText "Text Matching Properties"
- NotifyText "Notify by Text"(SelectedRows:oids)
- PropertyList "Print Matching Property List"
- SetFacilities(Facilities, RemoveFacilities)

**LettingsProspectArea**
- QuickAddLettingsProspectArea "Add Applicant Area"(Prospect>LettingsProspect, Area>PropertyArea)

**LettingsProspectLettingsFacility**
- QuickAddLettingsProspectLettingsFacility "Add Applicant Special Requirement"(Prospect>LettingsProspect, Type>LettingsFacilityType)

**LettingsProspectPropertyFacility**
- QuickAddLettingsProspectPropertyFacility "Add Applicant Required Facility"(Prospect>LettingsProspect, Type>PropertyFacilityType)

**LettingsProspectPropertyLink**
- QuickAddLettingsProspectPropertyLink "Add Viewed / Unsuitable"(Prospect>LettingsProspect, Property>PropertyStructure, Feedback:enum)

**LettingsProspectSourceType**
- QuickAddLettingsProspectSourceType "Add Applicant Source"(Name)

**LettingsProspectStatusType**
- QuickAddLettingsProspectStatusType "Add Applicant Status"(Name)

**LettingsRent**
- ChangeCollection "Change Next Collection Date"(TenancyOID:oid, Due:date)
- CreateFromTemplate "Setup From Template"(TenancyOID:oid, Template>ScheduleTemplate)
- OverrideSetupSchedule "Override Rent Schedule"(TenancyOID:oid, CompanyGridSelect:enum, OverrideReason)
- OverrideSetupScheduleBreakdown "Override Rent Breakdown"(CompanyGridSelect:enum, OverrideReason)
- SetupSchedule "Setup Rent Schedule"(TenancyOID:oid, CompanyGridSelect:enum)
- SetupScheduleBreakdown "Setup Rent Breakdown"(CompanyGridSelect:enum)

**LettingsService**
- CloneSalesService "Clone Service Type"(Jurisdiction>LettingsJurisdiction)

**LettingsTenancy** filter: SkipServiceTypes:bool, DashboardFiltering:enum, PropertyManager>Staff, Block>PropertyBlock, Branch>Branch, Property>PropertyStructure, ServiceType>LettingsService, ExcludeClosedTenancies:bool, Reference:int
- Abandon "Abandon Tenancy"
- AddAppointmentTenancy "Book Appointment"(DiaryControl:enum, ExtraComments, AppointmentType>DiaryAppointmentType, RemindMinsBefore:enum, Guests:refs, LettingsProperties:refs, SalesInstruction:refs)
- Advertise
- BlankForm "Blank Inspection Form"
- CancelAdvertised "Cancel Advertising"(CancelType>LettingsTenancyCancelType, Reason)
- CancelProposed "Cancel Tenancy"(CancelType>LettingsTenancyCancelType, Reason)
- ClearAdvanceRent
- ClearEndTenancy "Clear End Date"(EndType>LettingsTenancyEndType, Reason>LettingsTenancyEndTypeReason, ExtDetails, SendLLRescind:bool)
- Close "Close Tenancy"
- CompleteProgressionToStage "Complete Progression and Move Stage"(Sign:bool)
- EmailTenantPaymentRequests(Template:enum)
- EndTenancy "End Tenancy & Schedule Notice"(EndDate:date, EndTypeReason:multi, ExtDetails, EndNoticeDate:date, SendLLNotice:bool, SendLLRescind:bool)
- EndTypeReasons "End Types and Reasons"
- GeneratePaymentRequests "Generate Let Agreed Payment Requests"
- InviteTenantsToPartnerApp "Invite Tenants to App"(AppChoice:enum, App, From:enum, Subject, Message)
- IssueRentIncrease(ProposedRent:num, IncreaseDate:date, OverrideConfirmed:bool)
- LandlordEmailAgreement(CoverLetter:bool, CheckList:bool, Homelet:bool)
- LandlordPostAgreement(Contact:multi, CoverLetter:bool, CheckList:bool, Homelet:bool)
- LandlordPostInstruction "Post Landlord Instruction"
- LandlordPrintAgreement(Contact:enum, CoverLetter:bool, CheckList:bool, Homelet:bool)
- LeaveFeedback(Prospect>LettingsProspect, Feedback:enum)
- LetAgreedPayments(GridSelect:enum)
- ManagePaymentRequests(GridSelect:enum)
- MoveAbandonedDates "Move Abandoned Tenancy Dates"(DtStartDate:date, DtEndDate:date)
- MoveEndDateBack "Move Back End Date"(Ended:date)
- PostStandardDocument "Post Information Sheet"(ObjDocument>StandardDocument)
- PrintAgreements "Print Agreement & Docs"
- PrintBrochure "Print Lettings Brochure"(PropertyNumber:bool)
- PrintWindowDisplay "Print Lettings Window Display"(Paper>PaperType)
- Propose "Let Agreed"
- QuickAddLettingsTenancy "Add Tenancy"(TenancyProperty>PropertyOwnable)
- QuickImportTenancyStageOne "Quick Add Tenancy"(Area>PropertyArea, AreaName, Branch>Branch, PropertyURL)
- QuickImportTenancyStageTwo "Quick Add Tenancy"(Area:oid, PhotoLinks, FloorPlanLinks, EpcLinks, LandlordID>LettingsLandlord, LandlordTitle, LandlordForename, LandlordMiddleName, LandlordSurname, LandlordDOB:date, LandlordAddress1, LandlordAddress2, LandlordAddress3, LandlordAddress4, LandlordPostcode, LandlordMobilePhone, LandlordContactEmail, LandlordEmailLetters:bool, PropertyAddressNumber, PropertyAddress1, PropertyAddress2, PropertyAddress3, PropertyAddress4, PropertyPostcode, PropertyOwnableType:enum, PropertyDescription, PropertyFacilities, TenancyAdvertisedRent:num, TenancyDeposit:num, TenancyServiceType>LettingsService, TenancyStage:enum, TenancyStartDate:date, TenancyFixedDate:date, TenancyEndDate:date, Tenant1Title, Tenant1Forename, Tenant1MiddleName, Tenant1Surname, Tenant1DOB:date, Tenant1Email, Tenant1EmailLetters:bool, SendTenantAppInvite1:bool, Tenant2Title, Tenant2Forename, Tenant2MiddleName, Tenant2Surname, Tenant2DOB:date, Tenant2Email, Tenant2EmailLetters:bool, SendTenantAppInvite2:bool, Tenant3Title, Tenant3Forename, Tenant3MiddleName, Tenant3Surname, Tenant3DOB:date, Tenant3Email, Tenant3EmailLetters:bool, SendTenantAppInvite3:bool, Tenant4Title, Tenant4Forename, Tenant4MiddleName, Tenant4Surname, Tenant4DOB:date, Tenant4Email, Tenant4EmailLetters:bool, SendTenantAppInvite4:bool, Tenant5Title, Tenant5Forename, Tenant5MiddleName, Tenant5Surname, Tenant5DOB:date, Tenant5Email, Tenant5EmailLetters:bool, SendTenantAppInvite5:bool)
- RefreshPaymentRequests "Generate Payment Requests"(DescriptionOverride)
- RegeneratePaymentRequests
- RegisterDeposit "Register Deposit Master"(DepositScheme:enum, DatePaid:date, TenancyLengthMonths:int)
- RegisterDepositDPS "Register Deposit"(DatePaid:date, TenancyLengthMonths:int)
- ReleaseDeposits "Release Undisputed Deposits"
- RemoveFromPortal
- Renew "Renew Tenancy"
- ResetPortalPhotos
- SendCouncilTaxMeterLetter "Council Tax Letter"
- SendDocumentToSelected "Send Information Sheet"(SelectedRows:oids, ObjDocument>StandardDocument, IncludeGuarantors:bool, EmailSubject, EmailBody)
- SendElectricityMeterLetter "Electricity Meter Letter"
- SendEmail "Email a Tenancy"(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, AutoCC:bool, BCCPeople:refs, UploadedFiles:enum, Subject, Message)
- SendEmailTemplate(Template:enum)
- SendGasMeterLetter "Gas Meter Letter"
- SendInspectionLandlordLetter "Post Landlord Closing Inspection Letter"
- SendInspectionTenantLetter "Post Tenants Closing Inspection Letter"
- SendLandlordLetter "Post Landlord Inventory Letter"
- SendSMSText "Text a Tenancy"(From:enum, To:multi, Message:enum)
- SendStandardDocument "Send Information Sheet"(ObjDocument>StandardDocument, IncludeGuarantors:bool, EmailSubject, EmailBody)
- SendTenantLetter "Post Tenants Inventory Letter"
- SendWaterMeterLetter "Water Meter Letter"
- ShareBrochureByEmail "Share by Email"(ApplicationUser>User, Template:enum)
- ShareBrochureBySMS "Share by SMS"(ApplicationUser>User, Template:enum)
- Sign "Sign Tenancy"
- SubmitApplication "Submit Tenancy Application"(Prospect>LettingsProspect, Title, Forename, Middlename, Surname, DateOfBirth:date, Nationality:enum, EmailAddress, MobilePhone, EmailLetters:bool, TenantType:enum, UniversityNumber, LivingStatus, AgreedRent:num, AgreedRentPeriod, MoveDate:date, HoldingDepositAmount:num, HoldingDepositReceived:date, GeneralNotes, Held:bool)
- TestZoopla "Send Data To Zoopla"
- TestZooplaDelete "Delete Data To Zoopla"

**LettingsTenancyAutoCharge**
- DateSpecific "Add Date Specific Charge"(ParentOID:oid, Branch>Branch, Type:enum, Amount:num, NonVATCharge:bool, PersonType:enum, ApplyWhen:date, MinimumCalculatedCharge:num, SalesAccount>FinanceSalesType, NominalCode, Description:enum, RecurrenceType:enum, Recurrence:int, ApplyTo:enum)
- DeleteService "Delete Service Type Charge"
- DeleteTenancySpecific "Delete Tenancy Specific Charge"
- DisableServiceCharge "Disable Service Type Charge"(TenancyOID:oid)
- EditAutoCharge(ParentOID:oid, OID:oid, Branch>Branch, Type:enum, Amount:num, NonVATCharge:bool, PersonType:enum, ApplyWhen:enum, MinimumCalculatedCharge:num, SalesAccount>FinanceSalesType, NominalCode>FinanceNominalCode, Description:enum, RecurrenceType:enum, Recurrence:int, ApplyTo:enum, OffsetType:enum, OffsetDays:int, RestrictToRooms:int, IsEnabledForATenancy:bool)
- EnableServiceCharge "Enable Service Type Charge"(TenancyOID:oid)
- QuickAddLettingsTenancyAutoCharge "Add Auto Charge"(Branch>Branch, SalesAccount>FinanceSalesType, Tenancy>LettingsTenancy, ServiceType>LettingsService, PersonType:enum, ApplyWhen:enum, Type:enum, ApplyTo:enum, Description:enum, Amount:num, MinimumCalculatedCharge:num, OffsetType:enum, OffsetDays:int, RecurrenceType:enum, Recurrence:int, RestrictToRooms:int, NonVATCharge:bool)
- RemoveDueDate
- UpdateDueDate(NewDate:date)

**LettingsTenancyCancelType**
- QuickAddLettingsTenancyCancelType "Add Tenancy Cancellation Type"(Name)

**LettingsTenancyContractorLink**
- QuickAddLettingsTenancyContractorLink "Add Tenancy Contractor"(Tenancy>LettingsTenancy, Contractor>MaintenanceContractor)

**LettingsTenancyEndNotice**
- Issue
- PrintPDF "Print"
- Rescind(Reason)
- Skip

**LettingsTenancyEndType**
- Add(Name, SystemType:enum, ScheduleImmediately:bool, SkipNotices:bool, NoticeMonths:int, NoticeDays:int, AdditionalPostingDays:int, DueDayBefore:bool, LlNoticeCopy:bool, LlRescindCopy:bool, EndReason)

**LettingsTenancyEndTypeReason**
- QuickAddLettingsTenancyEndTypeReason "Add Tenancy End Type Reason"(TenancyEndType>LettingsTenancyEndType, Reason)
- SetSystemDefault
- SetUserDefault

**LettingsTenancyExtension** filter: Branch>Branch, Type>LettingsTenancyExtensionType, State:enum, FromDate:date, ToDate:date, ManagedBy>Staff
- BeginProposal
- Cancel "Cancel Proposal"(Reason)
- Complete "Complete Extension"
- Create "Create Extension Proposal"(TenancyOID:oid, Type>LettingsTenancyExtensionType, ProposalStart:date, ExtendBy:enum, And:enum, RentAmount:num, RentSchedule:enum)
- EditClauses(Clauses)
- GuarantorCopy "Post Guarantor Copy"
- LandlordAccept "Landlord Accepts"
- LandlordChase "Chase Landlord"
- LandlordPropose "Send Landlord Proposal"
- LandlordReject "Landlord Rejects"(Reason)
- LandlordSendCopyToSign "Post Landlord Signing Copy"
- LandlordSigned
- TenantsAccept
- TenantsChase "Chase Tenants"
- TenantsPropose "Send Tenant Proposal"
- TenantsReject(Reason)
- TenantsSendCopyToSign "Post Tenant Signing Copy"
- TenantsSigned

**LettingsTenancyInventoryRoomOrder**
- GenerateItems "Generate Room List"(ParentTenancy>LettingsTenancy)
- OrderRooms(OrderRooms:enum)
- RegenerateItems "Regenerate Room List"(ParentTenancy>LettingsTenancy)

**LettingsTenancyRentIncreaseNotice**
- Authorise
- PrintPDF "Print"
- Rescind(Reason)
- Void(Reason)

**LettingsTenancyType**
- QuickAddLettingsTenancyType "Add Tenancy Agreement Type"(Name, PlaceOfGBRegistration:enum)

**LettingsTenancyUtilityAndServiceCharge**
- ChangeDescription(NewDescription)
- ChangeNextChargeDate(NewDate:date)
- DeleteCharge
- SetupNewCharge "Setup Charge"(TenancyOID:oid, Start:date, End:date, Schedule:enum, Type>ApplicationUtilityAndServiceChargeType, Description:enum, Recipient>Person, Amount:num, RecipientChargeAmount:num)
- SetupScheduleBreakdown "Setup Charge Breakdown"(CompanyGridSelect:enum)

**LettingsTenant** filter: County>PropertyCounty, Branch>Branch, Forename, Surname, Exclude:bool
- BulkChase(SelectedRows:oids, Type:multi)
- ChaseEmail "Send Chase Email"(Type:multi)
- ChaseSMS "Send Chase SMS"(Type:multi)
- ChaseTelephone "Record Telephone Call"(Type:multi, Reason)
- CreateFromApplicant "Add from Applicant"(TenancyOID:oid, Applicant>LettingsProspect, EmailLetters:bool, SendTheTenantAppInvite:bool)
- CreateFromExisting "Add from Tenant"(TenancyOID:oid, Tenant>Person, EmailLetters:bool, SendTheTenantAppInvite:bool)
- CreateFromOnlineApplicant "Add from Online Applicant"(TenancyOID:oid, GridSelect:enum, EmailLetters:bool, SendTheTenantAppInvite:bool)
- CreateNew "Add Tenant"(TenancyOID:oid, Title, Forename, MiddleName, Surname, EmailAddress, MobilePhone, EmailLetters:bool, SendTheTenantAppInvite:bool)
- DelayChasing(Until:date, Reason)
- Delete
- DownloadAUDDIS "1. Download AUDDIS BACS"(SelectedRows:oids)
- EmailAgreement(CoverLetter:bool, CheckList:bool, PaymentForms:bool, Homelet:bool, GuarantorCopy:bool)
- EmailTenantPaymentRequest "Email Tenant Payment Requests"(Template:enum)
- HeadTenant "Make Head Tenant"
- ImportFromOnlineApplicant(GridSelect:enum, EmailLetters:bool, SendTheTenantAppInvite:bool)
- MakeAdvanceDue "Make Advance Due Now"
- MakeDepositDue "Make Deposit Due Now"
- MakeRentDue(Amount:num, Description:enum)
- MakeRentUndue(Amount:num, Description:enum)
- PostAgreement(Envelope>ElectronicSignEnvelope, Contact:enum, CoverLetter:bool, CheckList:bool, PaymentForms:bool, Homelet:bool, GuarantorCopy:bool)
- PreviewTenantReminder(Sms:bool)
- PrintAgreement(Contact:enum, CoverLetter:bool, CheckList:bool, PaymentForms:bool, Homelet:bool, GuarantorCopy:bool, ElectronicSignatureAgreement:bool)
- ReleaseTenant
- RemoveHeadTenant "Remove Head Tenant Status"
- RentBook "Print Rent Book"
- RentRefund "Manual Rent Refund"(Amount:num)
- RentTrasnfer "Manual Rent Transfer"(Amount:num)
- SendChaseLetter(Type:multi)
- SendDDLetters "2. Send DD Confirmation Letters"(Confirm:bool, SelectedRows:oids)
- SendEmail "Email the Tenancy"(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, AutoCC:bool, BCCPeople:refs, UploadedFiles:enum, Subject, Message)
- SendTenantReminder(Sms:bool)
- SetupDD "3. Mark as Ready to Call"(SelectedRows:oids)
- UnReleaseTenant "Un-release Tenant"

**LettingsTenantAccountStatusType**
- QuickAddLettingsTenantAccountStatusType "Add Tenant Account Status"(Name)

**MCPConnectorSeat**
- Revoke "Revoke Seat"
- SetCallLimit(OverageBlocks:int)

**MaintenanceCertificate** filter: DashboardFiltering:enum, Branch>Branch, Staff>Staff, StaffResponsible>Staff, Property>PropertyOwnable, Type>MaintenanceCertificateType, Show:enum, Responsibility:enum, Retired:bool
- Activate(Reason)
- CreateCertificate "Add Certificate"(Type>MaintenanceCertificateType, Property>PropertyOwnable, DueAt:date)
- CreateMaintenanceJob "Add Maintenance Job"
- ImportEPC(Addresses:enum)
- QuickAddMaintenanceCertificate "Add Maintenance Certificate"(CertificateType>MaintenanceCertificateType, Property>PropertyStructure)
- Retire(Reason)

**MaintenanceCertificateNote**
- QuickAddMaintenanceCertificateNote "Add Note"(User>User, Certificate>MaintenanceCertificate, Content, NoteType>ApplicationNoteType)

**MaintenanceCertificateStatusType**
- QuickAddMaintenanceCertificateStatusType "Add Maintenance Certificate Status Type"(Name)

**MaintenanceContractor** filter: County>PropertyCounty, Branch>Branch, Forename, Surname, CompanyName

**MaintenanceContractorAreaLink**
- QuickAddMaintenanceContractorAreaLink "Add Contractor Area"(Area>PropertyArea, Contractor>MaintenanceContractor)

**MaintenanceContractorType**
- QuickAddMaintenanceContractorType "Add Contractor Type"(Name, OnePerArea:bool, OnePerTenancy:bool)

**MaintenanceFixFloWorkItem**
- AcceptJob "Accept Job Request"(Tenant>LettingsTenant)
- RejectJob "Reject Job Request"(Tenant>LettingsTenant, Reason)

**MaintenanceJob** filter: Branch>Branch, Staff>Staff, AssignedStaff>Staff, Property>PropertyOwnable, Instruction>SalesInstruction, Contractor>MaintenanceContractor, Type>MaintenanceJobType, Show:enum, NextAction:enum, Priority:enum, Status:multi
- CanAuthoriseInvoice(Contractor>MaintenanceContractor, Amount:num, ApprovedSpend:num)
- CloseJob
- DownloadPDF "Print Job Sheet"
- Email "Email Contractor"
- EmailLandlord(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, AutoCC:bool, BCCPeople:refs, AutoAttachMaintenanceJob:bool, UploadedFiles:enum, Subject, Message)
- EmailVendor "Email Vendors"(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, AutoCC:bool, BCCPeople:refs, UploadedFiles:enum, Subject, Message)
- JobSheetSent(Sent:bool)
- MaintenanceDeduction "Property Maintenance Deduction"(Property>PropertyOwnable, Contractor>MaintenanceContractor, AddContractorName:bool, Amount:num, VATAmount:num, Desc, NominalCode>FinanceNominalCode, NRLExempt:bool)
- SendEmail "Email the Tenancy"(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, AutoCC:bool, BCCPeople:refs, UploadedFiles:enum, Subject, Message)
- SendEmailTemplate(Template:enum)
- SendSMSText "Text the Tenancy"(From:enum, To:multi, Message:enum)
- SendSMSTextContractor "SMS Contractor"(From:enum, To:multi, Message:enum)
- SendSMSTextLandlord "SMS Landlord"(From:enum, To:multi, Message:enum)

**MaintenanceJobStatusType**
- QuickAddMaintenanceJobStatusType "Add Maintenance Job Status"(Name)

**MaintenanceJobType**
- QuickAddMaintenanceJobType "Add Maintenance Job Type"(Name)

**MaintenanceNote**
- QuickAddMaintenanceNote "Add Maintenance Job Note"(User>User, Job>MaintenanceJob, Content, NoteType>ApplicationNoteType)

**MaintenanceOnlineRequestWorkItem**
- AcceptJob "Accept Job Request"
- RejectJob "Reject Job Request"(Reason)

**MaintenancePreference**
- QuickAddMaintenancePreference "Add Maintenance Preference"(Property>PropertyStructure, Name, Notes)

**MaintenanceSubmittedInvoice** filter: Branch>Branch, ManagedBy>Staff, State:enum, Job>MaintenanceJob, Contractor>MaintenanceContractor, RentalProperty>PropertyOwnable, Instruction>SalesInstruction, FromDate:date, ToDate:date
- ApplyCharge(ChargeExVAT:num, SalesType>FinanceSalesType, PersonToCharge:enum, Desc, NominalCode>FinanceNominalCode)
- ApplyRefund(ChargeExVAT:num, SalesType>FinanceSalesType, PersonToRefund:enum, Desc, NominalCode>FinanceNominalCode)
- ApprovedChargeOwnerRefundContractor "Authorise: Charge Owner & Refund Contractor"(ChargeExVAT:num, SalesType>FinanceSalesType, OwnerToCharge:enum, ContractorToRefund>MaintenanceContractor, RefundToContractorExVAT:num, Desc, NominalCode>FinanceNominalCode, RefundChargeType>FinanceSalesType, RefundNominalCode>FinanceNominalCode)
- AuthoriseWithFee "Authorise with Agency Fee"(FeeExVAT:num, SalesType>FinanceSalesType, FeeDescription, NominalCode>FinanceNominalCode)
- ChargeOwnerRefundContractor "Charge Owner & Refund Contractor"(ChargeExVAT:num, SalesType>FinanceSalesType, OwnerToCharge:enum, ContractorToRefund>MaintenanceContractor, RefundToContractorExVAT:num, Desc, NominalCode>FinanceNominalCode, RefundChargeType>FinanceSalesType, RefundNominalCode>FinanceNominalCode)
- CloseJob "Authorise"
- PaymentStatus
- Reject "Reject Invoice"

**MarketWatchClientSubscription**
- CancelSubscription
- QuickAddMarketWatchClientSubscription "Add Agent Watch Subscription"(Postcode, Area>PropertyArea, Branch>Branch)
- Subscribe "Add Postcode Subscription"(Postcode, Branch>Branch)

**MarketWatchCompetitor**

**MarketWatchLead** filter: LeadType:enum, State:enum, Competitor>MarketWatchCompetitor, Area:refs, FromBeds:enum, ToBeds:enum, PropertyType:enum, OnlyFullAddress:bool
- FindOwner
- ImportSales "Import Sales Property"(Branch>Branch, ImportVendor:bool, AdvertiseInstruction:bool)
- ImportTenancy "Import Lettings Property"(Branch>Branch, ImportVendor:bool, AdvertiseInstruction:bool)
- PostLeadLetter "Instantly Post Letter with agentPost"(Letter:enum)
- PrintLeadLetter "Manually Print Letter"(Letter:enum)

**MarketWatchNote**
- QuickAddMarketWatchNote "Add Agent Watch Note"(Lead>MarketWatchLead, Content)

**MarketWatchSubscription**
- QuickAddMarketWatchSubscription "Add Agent Watch Area"(Name, Area>PropertyArea, Branch>Branch)

**MasterCustomEMailDomain**
- AddEmailDomain(DomainName, SetAsDefault:bool)
- DeleteDomain "Delete"
- MakeDomainDefault "Make Default"
- SetForwardOnlyValue(ForwardOnlyValue:bool)

**MasterExcludeAutoRecDetails**
- Add(Note, AccountNumber, AccountSort)
- DeleteDetails "Delete"

**MasterIPFilterRange**
- AddMasterIPFilterRange "Add IP Filter Range"(Name, RangeType:enum, Allow:bool, FromAddress, ToAddress)
- DeleteMasterIPFilterRange "Delete"

**MasterResource**
- DownloadMasterResource "Download"
- RemoveMasterResource "Remove"
- ReplaceMasterResourceContent "Replace Content"(FileUpload:enum)
- UploadMasterResource "Upload New Master Resource"(ResourceName)

**MasterStaff**
- DisableCalmonyAdminStaff "Disable Calmony Admin"
- DisableStaff "Disable"
- DisableTwoFactorAuthentication
- EnableCalmonyAdminStaff "Enable Calmony Admin"
- EnableStaff "Enable"
- RemoveSingleSignOn(Confirm:bool)
- ResetPassword(Password, ReEnterPassword)
- SendSSOLink "Send Single Sign-on Setup Link"(Email)

**MasterSystemLetterTemplate**
- Delete
- DownloadTemplate "Download Template File"
- UploadDocx "Upload Docx Template"(FileUpload:enum)

**MasterUserLogEvent** filter: FromDate:date, ToDate:date

**MessagingAttachment**
- SendToStoredDocuments "Send to Saved Documents"(Person>Person, Property>PropertyOwnable, SalesInstruction>SalesInstruction, Tenancy>LettingsTenancy, MaintenanceJob>MaintenanceJob, MaintenanceCertificate>MaintenanceCertificate, SalesOffer>SalesOffer)

**MessagingEMailAccount**
- AddAccount(Name, Address, Domain:enum)
- DefaultBranch "Make Branch Default"(Branch>Branch)
- DefaultCompany "Make Company Default"
- DefaultStaff "Make Staff Default"(Staff>Staff)
- ResetAllDefaults
- SetEmailAccountEmailSignature(EmailSignatureHtml)
- UploadHTMLSignature(NewSignatureContent)

**MessagingMessage**
- AssigneWorkItemMessaging "Assign"(AssignTo>Branch, AssignToStaff>Staff)
- CreateEmailDraft

**MessagingNote**
- DownloadOriginalEmail
- Forward(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, BCCPeople:refs, UploadedFiles:enum, Subject:enum, Message)
- Link "Link as Note"(MessageOID:oid, NoteType>ApplicationNoteType, Person>Person, Property>PropertyOwnable, SalesInstruction>SalesInstruction, SalesOffer>SalesOffer, MaintenanceJob>MaintenanceJob, MaintenanceCertificate>MaintenanceCertificate)
- Print
- Reply(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, BCCPeople:refs, UploadedFiles:enum, Subject:enum, Message)
- ReplyAll(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, BCCPeople:refs, UploadedFiles:enum, Subject:enum, Message)
- ReplySMS "Reply"(From:enum, ToNumbers, Message:enum)

**MessagingTextAccount**
- AddOutgoingAccount "Add Outgoing Only Account"(From)
- DefaultBranch "Make Branch Default"(Branch>Branch)
- DefaultCompany "Make Company Default"
- DefaultStaff "Make Staff Default"(Staff>Staff)

**MessagingWorkItem**
- ConvertToSales "Convert To Sales Enquiry"(Type>SalesEnquiryType)
- Forward(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, BCCPeople:refs, UploadedFiles:enum, Subject:enum, Message)
- Link "Link as Note"(MessageOID:oid, NoteType>ApplicationNoteType, Person>Person, Property>PropertyOwnable, SalesInstruction>SalesInstruction, SalesOffer>SalesOffer, MaintenanceJob>MaintenanceJob, MaintenanceCertificate>MaintenanceCertificate)
- MarkSpam "Mark as Spam"
- Print
- Reply(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, BCCPeople:refs, UploadedFiles:enum, Subject:enum, Message)
- ReplyAll(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, BCCPeople:refs, UploadedFiles:enum, Subject:enum, Message)
- ReplyAllAI "Ai Reply"(Response:enum, Custom, Original, OriginalSMS)
- ReplyEmail "Reply by Email"(ReplyAll:bool, Forward:bool, From:enum, ToPeople:refs, CCPeople:refs, BCCPeople:refs, Subject, Message, LeaveOriginalOpen:bool, AttachmentsDraftOID:oid)
- ReplySMS "Reply"(From:enum, ToNumbers, Message:enum)
- SendToStoredDocuments "Send to Saved Documents"(Person>Person, Property>PropertyOwnable, SalesInstruction>SalesInstruction, Tenancy>LettingsTenancy, MaintenanceJob>MaintenanceJob, MaintenanceCertificate>MaintenanceCertificate, SalesOffer>SalesOffer)
- SendToStoredDocumentsDisplayAndAdd(NewDocumentHolder:oid, GridSelect:enum)
- UnMarkSpam "Unmark as Spam"

**Note** filter: MessageType:enum, Branch>Branch, User:oid, Crm:bool, Property:oid, Docusign:oid, From:date, To:date, NoteTypes:multi
- AnonymizeNote(RequestedBy>Staff, Reason)
- ArchiveNote(Reason)
- QuickAddNote "Add Note"(User>User, Content)
- UnArchiveNote "Un-Archive Note"(Reason)

**Object**
- Archive
- BulkArchive "Archive"(SelectedRows:oids)
- UnArchive "Un-Archive"(User>User)

**Person**
- AddContact(ContactType:enum, Title, Forename, Surname, OrganisationName, Address1, Address2, Address3, Address4, Postcode, Country:enum, LandPhone, MobilePhone, EmailAddress)
- AllowInvoiceCreation
- ApplyCharge(ChargeExVAT:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date, LettingsProperty>PropertyOwnable, SalesInstruction>SalesInstruction)
- ApplyRefund(RefundExVAT:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date, LettingsProperty>PropertyOwnable, SalesInstruction>SalesInstruction)
- ApplyRequestedAMLExemption "Apply AML Grandfathering Exemption"(Reason)
- BulkMissingDetails "Send Missing Details Form"(SelectedRows:oids)
- BulkSendIDCheck "Send ID Check Emails"(SelectedRows:oids)
- BulkVerify "Begin Calmony Verification"(SelectedRows:oids)
- CalmonyVerifyAllow "Begin Calmony Verify"
- CalmonyVerifyAllowNew "Begin New Clean Verify"
- CalmonyVerifyStop "Stop Calmony Verify"
- CheckBank "Confirm Bank Account Owner"
- CreateInvoice(AutomaticallySendInvoiceLetter:bool, GridSelect:enum)
- EditInWord "Write a Letter in Word"(Contact>Contact)
- EmailReceipt "Email Receipts"(Receipt:multi)
- ExportVerification "Export Calmony Verification"(Confirm:bool)
- FindLastPaymentDetails "Find Last Payment Details - Full"
- FindLastPaymentsMade "Find Last Payment Details"
- ImportVerification "Import Calmony Verification"(EncryptedData, Confirm:bool)
- InviteToPartnerApp "Invite to App"(AppChoice:enum, App, From:enum, Subject, Message)
- JournalTransfer
- JournalTransferClosed
- LinkVerification "Share Calmony Verification"(LinkVerificationToAnotherPerson>Person, Confirm:bool)
- MaintenanceDeduction
- PayPeople "Make a Payment"(BankAccount>FinanceBankAccount, PaymentType:enum, Invoicing:enum, ChequeNo, Desc, Amount:num, Invoices:bool)
- PayPeopleModulr "Make Fast Payment"(BankAccount>CalmonyBankAccount, Invoicing:enum, Desc, Amount:num, AppCode)
- PayPeopleOpenBanking "Make Open Banking Payment"(BankAccount>FinanceBankAccount, Invoicing:enum, Desc, Amount:num)
- PerformSanctionsCheck "Update Sanctions Check"
- PrinReceipt "Print Receipts"(Receipt:multi)
- RecordExternalPayment "Record an External Payment"(Account>FinanceBankAccount, Amount:num, Desc)
- RecordExternalRefund "Record an External Refund"(Account>FinanceBankAccount, Amount:num, Desc)
- RefundCard "Card Refund"(Account>FinanceBankAccount, Amount:num, Desc)
- RequestAMLExemption(Type:enum, Reason, Amount:num, UploadedFiles:enum)
- RequestSTO "Setup Standing Order with App"(Bank>FinanceBankAccount, Type:enum, GeneralDescription, Frequency:enum, Amount:num, FirstPayment:date, LastPayment:date)
- RequestSinglePayment "Request a Payment with App"(Bank>FinanceBankAccount, GeneralAmount:num, GeneralDescription, AmountBondOutstanding:num, AmountRentOutstanding:num)
- Search "Search People and Properties"(Phrase, Kinds, Top:int, Skip:int, IncludeArchived:bool)
- SendCalmonyVerifyQuery "Ask Calmony About Verification"(Subject, Message)
- SendEmail(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, AutoCC:bool, BCCPeople:refs, UploadedFiles:enum, Subject, Message)
- SendEmailIDCheck "Chase Outstanding ID Checks"
- SendEmailVerifyMissingDetails "Send Verify Missing Details Form"(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, Subject, Message)
- SendSMSText(From:enum, ToNumbers, Message:enum)
- SendSingleSignOnEmail "Send Single Sign-on email"(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, Subject, Message)
- SendVerifyMissingDetailsForm "Email Missing Details Form"
- SetLPID "Update LP ID - ADMINISTRATOR"(Id)
- TakeACardPayment(Bank>FinanceBankAccount, GeneralAmount:num, GeneralDescription, AmountBondOutstanding:num, AmountRentOutstanding:num)
- TakePayment "Take a Payment"(Account>FinanceBankAccount, Type:enum, Amount:num, Desc)
- TakePaymentInvoices "Take a Payment - Specific Invoices / Deductions"(Account>FinanceBankAccount, Type:enum, Amount:num, Desc, GridSelect:enum)
- TakePaymentePDQ "Take a Barclays ePDQ Payment"(Account>FinanceBankAccount, AMOUNT:num, Desc, CARDNO, IsCreditCard:bool, ED, CVC, Name, Address1, Address2, Address3, Postcode, Phone, Email)
- TakePaymentePDQ3D "Take a Barclays ePDQ Payment 3D Secure"(Account>FinanceBankAccount, AMOUNT:num, Desc, CARDNO, IsCreditCard:bool, ED, CVC, Name, Address1, Address2, Address3, Postcode, Phone, Email)
- TransferBetweenPeopleFromAnother "Transfer From Another Person"(FromPerson>Person, Property>PropertyOwnable, Amount:num, Desc, NominalCode>FinanceNominalCode)
- TransferBetweenPeopleToAnother "Transfer To Another Person"(ToPerson>Person, Property>PropertyOwnable, Instruction>SalesInstruction, Amount:num, Desc, NominalCode>FinanceNominalCode)

**PooledAccountMemberDetails** filter: Account>CalmonyBankAccount

**PortalAdditionalMedia**
- AddPortalAdditionalDocument "Add Media"(Property>PropertyOwnable, Instruction>SalesInstruction, CustomPortalMediaType>ApplicationCustomPortalMediaType, MediaCaption, MediaURL)

**PowerReportingReport** filter: Source, Branch>Branch, Staff>Staff, Category:enum
- AddCollection "Add Linked Record List"(NLinkedRecord:int, Collection:enum)
- AddReference "Add Linked Record"(NLinkedRecord:int, Reference:enum)
- AggregateColumns "Aggregate Column"(NLinkedRecord:int, Aggregate:enum, Column:enum, GroupTitle, FooterTitle)
- AggregateColumnsRemove "Remove"(NLinkedRecord:int, Field:enum, FieldID)
- Columns "Select Columns"(NLinkedRecord:int, Columns:multi)
- CompareColumnSingle "Single Column Compare"(NLinkedRecord:int, Column:enum)
- CompareColumnSingleRemove "Remove"(NLinkedRecord:int, IsLinkCompare:bool, Field:enum, FieldID)
- CompareColumnSingleStep2 "Single Column Compare"(NLinkedRecord:int, Column:enum, FieldID, IsLinkCompare:bool, Title, TrueValue, FalseValue, Comparator:enum, ValueBO:enum, ValueShort:int, ValueInt:int, ValueDecimal:num, ValueString, ValueEnum:enum, ValueCustomEnum:enum, ValueBool:bool, ValueDateRange:enum)
- FilterColumns "Grid Filter"(NLinkedRecord:int, Column:enum)
- FilterColumnsRemove "Remove"(NLinkedRecord:int, Field:enum, FieldID)
- FilterColumnsStep2 "Grid Filter"(NLinkedRecord:int, Column:enum, FieldID, Comparator:enum, ValueBO:enum, ValueShort:int, ValueInt:int, ValueDecimal:num, ValueString, ValueEnum:enum, ValueEnumMultiSelect:multi, ValueCustomEnum:enum, ValueBool:bool, ValueDateRange:enum, HideFilter:bool)
- NegativeReportingDisable "Disable Negative Reporting"(NLinkedRecord:int)
- NegativeReportingEnable "Enable Negative Reporting"(NLinkedRecord:int)
- RemoveFromChain "Remove"(NLinkedRecord:int)

**PropertyArea**
- ClearAreas(ProspectOID:oid)
- QuickAddPropertyArea "Add Area"(Branch>Branch, Name)
- SalesClearAreas "Clear Areas"(ProspectOID:oid)
- SalesSpecifyAreas "Set Area Criteria"(ProspectOID:oid, GridSelect:enum)
- SalesSpecifyAreasAll "Select All Branch Areas"(ProspectOID:oid)
- SalesSpecifyAreasCompanyAll "Select All Areas"(ProspectOID:oid)
- SpecifyAreas "Set Area Criteria"(ProspectOID:oid, GridSelect:enum)
- SpecifyAreasAll "Select All Branch Areas"(ProspectOID:oid)
- SpecifyAreasCompanyAll "Select All Areas"(ProspectOID:oid)

**PropertyBlock** filter: County>PropertyCounty, Branch>Branch
- PortfolioExtended "Portfolio Report - Extended"(FromDate:date, ToDate:date)
- QuickAddPropertyBlock "Add Property Block"(PropertyOwnableType:enum)
- SendEmail "Email the Block Tenancies"(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, AutoCC:bool, BCCPeople:refs, UploadedFiles:enum, Subject, Message)

**PropertyCounty**
- QuickAddPropertyCounty "Add County"(Name)

**PropertyDeveloper** filter: County>PropertyCounty, Branch>Branch, Name

**PropertyDeveloperPreferredAgent**
- QuickAddPropertyDeveloperPreferredAgent "Add Preferred Agent"(PropertyDeveloper>PropertyDeveloper, EstateAgent>SalesAgent, PreferredAgentStatus:enum, Note)

**PropertyDeveloperSiteNote**
- QuickAddPropertyDeveloperSiteNote "Add Site Note"(User>User, PropertyDeveloperSite>PropertyDeveloperSite, Content, NoteType>ApplicationNoteType)

**PropertyFacility**
- QuickAddPropertyFacility "Add Property Facility"(Property>PropertyStructure, Type>PropertyFacilityType, Comment)

**PropertyFacilityType**
- QuickAddPropertyFacilityType "Add Property Facility Type"(Name, SystemType:enum)

**PropertyFeedbackLettings** filter: Branch>Branch, From:date, To:date, CreatedBy>Staff
- AddFeedback "Add Feedback (Lettings)"(CreatedBy>Staff, ParentProperty>PropertyOwnable, DateOfViewing:date, ViewingType>ApplicationViewingType, Prospect>LettingsProspect, Recommendation, Feedback:enum)

**PropertyFeedbackSales** filter: Branch>Branch, From:date, To:date, CreatedBy>Staff
- AddFeedback "Add Feedback (Sales)"(CreatedBy>Staff, ParentInstruction>SalesInstruction, DateOfViewing:date, ViewingType>ApplicationViewingType, Buyer>SalesApplicantBuyer, AssociatedAgent>SalesAssociatedAgent, Recommendation, Feedback:enum)

**PropertyKey** filter: Status:enum, Type:enum, Branch>Branch, Staff>Staff, StatusDate:enum
- CheckIn
- CheckOutToMe "Check Out to Myself"(BunchOID:oid, Details, Room>PropertyRoom)
- CheckOutToMeOffice "Check Out to Myself"(Bunch>PropertyKeyBunch, Details, Room>PropertyRoom)
- CheckOutToMeStaff "Check Out to Staff"(Staff>Staff, Bunch>PropertyKeyBunch, Details, Room>PropertyRoom)
- CheckOutToMeTenant "Check Out to Myself"(Bunch>PropertyKeyBunch, Details, Room>PropertyRoom)
- CheckOutToPerson(BunchOID:oid, Person>Person, Details, Phone, Room>PropertyRoom)
- CheckOutToPersonOffice "Check Out to Person"(Bunch>PropertyKeyBunch, Person>Person, Details, Phone, Room>PropertyRoom)
- CheckOutToPersonTenant "Check Out to Person"(Bunch>PropertyKeyBunch, Person>Person, Details, Phone, Room>PropertyRoom)
- CheckOutToPhoneNumber "Manual Check Out"(BunchOID:oid, Details, Phone, Room>PropertyRoom)
- CheckOutToPhoneNumberOffice "Manual Check Out"(Bunch>PropertyKeyBunch, Details, Phone, Room>PropertyRoom)
- CheckOutToPhoneNumberTenant "Manual Check Out"(Bunch>PropertyKeyBunch, Details, Phone, Room>PropertyRoom)
- Missing "Report Key as Missing"(Details)

**PropertyKeyBunch** filter: Status:enum, Type:enum, Branch>Branch, Staff>Staff, StatusDate:enum
- CheckOutToMeBunch "Check Out to Myself"(Details, Room>PropertyRoom)
- CheckOutToPersonBunch "Check Out to Person"(Person>Person, Details, Phone, Room>PropertyRoom)
- CheckOutToPhoneNumberBunch "Manual Check Out"(Details, Phone, Room>PropertyRoom)
- CheckOutToStaff(Staff>Staff, Details, Room>PropertyRoom)
- QuickAddPropertyKeyBunch "Add Key Bunch"(Property>PropertyStructure, KeyBunchNumber, Description:enum, KeyBunchType:enum)

**PropertyMortgage** filter: Branch>Branch, Type:enum

**PropertyNote**
- QuickAddPropertyNote "Add Property Note"(User>User, Property>PropertyStructure, Content, NoteType>ApplicationNoteType)

**PropertyOwnable** filter: Street, Branch>Branch, Area>PropertyArea, KeyBunch, Reference
- AddAppointmentProperty "Book Appointment"(DiaryControl:enum, ExtraComments, AppointmentType>DiaryAppointmentType, RemindMinsBefore:enum, Guests:refs, LettingsProperties:refs, SalesInstruction:refs)
- CheckUPRN
- CreateSalesInstructionFromLettings "Sell Lettings Property"(Service>SalesService, Vendor>SalesVendor)
- FindUPRN(Postcode, AddressQuery)
- FindUPRNSelectAddress "Find UPRN - Confirm Address"(AddressChoice:enum, Candidates, Property>PropertyOwnable)
- ImportEPC(Addresses:enum)
- MaintenanceCharge "Apply Property Charge"(Amount:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date)
- MaintenanceDeduction(Contractor>MaintenanceContractor, AddContractorName:bool, Amount:num, VATAmount:num, Desc, NominalCode>FinanceNominalCode, NRLExempt:bool)
- MaintenanceRefund "Apply Property Refund"(Amount:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date)
- PropertyOwnableGeo "Recalculate Geo Location"

**PropertyPhoto**
- OrderPhotos(PhotoOwner:int, OrderPhotos:enum)
- QuickAddPropertyPhoto "Add Photo"(Property>PropertyStructure, InventoryItem>LettingsInventoryItem, InspectionItem>LettingsClosingInspectionItem, InterimInspection>LettingsInterimInspection, Instruction>SalesInstruction)

**PropertyProgressionItem**
- Add(Contents, DueDateDays:int)
- QuickAddPropertyProgressionItem "Add Property Progression Checklist Item"(Contents, DueDateDays:int)

**PropertyProgressionItemResult**
- AssignStaff(Staff>Staff)
- Completed "Mark as Completed"(Comments)
- Incomplete "Mark as Incomplete"
- QuickAddPropertyProgressionItemResult "Add Property Progression Checklist Item"(Item>PropertyProgressionItem, Property>PropertyOwnable)

**PropertyReceivershipCase** filter: Branch>Branch, Status:enum

**PropertyRoom**
- OrderRooms(OrderRooms:enum)
- QuickAddPropertyRoom "Add Room"(Parent>PropertyStructure, SalesInstruction>SalesInstruction, Address1)

**PropertyStructure** filter: Street, Branch>Branch, Area>PropertyArea, KeyBunch, Reference

**QueryInstance**
- QuickAddQueryInstance "Add Informatic"(Staff>Staff, Type:enum, AutoRefresh:enum, Column:enum)

**ReferencingCheck** filter: Branch>Branch, Staff>Staff, Type:enum, Created:enum, Risk:enum, State:enum, Order:enum

**ReferencingDocument**
- QuickAddReferencingDocument "Add Referencing Document"(Staff>Staff, Person>Person, OnlineApplicant>LettingsApplicantWorkItem, Prospect>LettingsProspect, Type:enum)

**ReminderItem** filter: Branch>Branch, Staff>Staff, RemindersOlder7:bool

**ReminderWorkItem**
- Snooze(Snooze:enum)

**RightmoveRealtimeQueueItem**
- ClearFailedItems
- ClearOverdueItems
- DeleteQueueItem "Delete"
- OutputErrorMessage "Download Error"
- SynchroniseRightmoveLive "Refresh Branch"(ApplicationBranch>Branch)

**SalesAddInstructionWorkItem**
- ImportSalesInstruction

**SalesAgent** filter: County>PropertyCounty, Branch>Branch, Name, Postcode

**SalesApplicantBuyer** filter: County>PropertyCounty, Branch>Branch, Name
- BulkNotifyEmail "Notify by Email"(SelectedRows:oids, ParentInstruction>SalesInstruction)
- BulkNotifyPost "Notify by Post"(SelectedRows:oids, ParentInstruction>SalesInstruction)
- BulkNotifyText "Notify by Text"(SelectedRows:oids, ParentInstruction>SalesInstruction)
- CreateVendor "Create as Vendor"
- EmailBrochures "Email Property Details"(GridSelect:enum)
- EmailBrochuresInvestment "Email Investment Details"(GridSelect:enum)
- FindMatches "Find Matching People"(Email, Mobile)
- MakeAnOffer(SalesInstruction>SalesInstruction)
- PostBrochures(GridSelect:enum)
- PropertyPhone "Record Property Phone Call"(GridSelect:enum, Type:enum, Notes)
- SMSBrochures "Send SMS Property Details"(GridSelect:enum)

**SalesApplicantBuyerArea**
- QuickAddSalesApplicantBuyerArea "Add Applicant Buyer Area"(Buyer>SalesApplicantBuyer, Area>PropertyArea)

**SalesApplicantBuyerFeature**
- QuickAddSalesApplicantBuyerFeature "Add Required Feature"(SalesApplicantBuyer>SalesApplicantBuyer, Type>SalesFeatureType, Comment)

**SalesApplicantBuyerMatchingProperty**
- EmailBrochures "Email Property Details"(SelectedRows:oids, Buyer>SalesApplicantBuyer, Redirect:enum)
- EmailBrochuresInvestment "Email Investment Details"(SelectedRows:oids, Buyer>SalesApplicantBuyer, Redirect:enum)
- MarkSuitable "Suitable"
- MarkUnsuitable "Unsuitable"(Feed)
- PostBrochures(SelectedRows:oids, Buyer>SalesApplicantBuyer)
- PrintBrochure(Editable:bool)
- SMSBrochures "Send SMS Property Details"(SelectedRows:oids, Buyer>SalesApplicantBuyer, Redirect:enum)

**SalesAssociatedAgent**
- ApplyAssociatedAgentChargeAgent "Apply Charge - Agent"(ChargeExVAT:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date)
- ApplyAssociatedAgentChargeContractor "Apply Charge - Contractor"(ChargeExVAT:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date)
- ApplyAssociatedAgentRefundAgent "Apply Refund - Agent"(RefundExVAT:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date)
- ApplyAssociatedAgentRefundContractor "Apply Refund - Contractor"(RefundExVAT:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date)
- QuickAddSalesAssociatedAgent "Add Sales Associated Agent"(Agent>SalesAgent, Contractor>MaintenanceContractor, ChainBase>SalesChainBase, Status:enum, Notes)

**SalesAssociatedAgentNote**
- QuickAddSalesAssociatedAgentNote "Add Sales Associated Agent Note"(User>User, SalesAssociatedAgent>SalesAssociatedAgent, Content, NoteType>ApplicationNoteType)

**SalesAutoCharge**
- CreateSalesAutoCharge "Create Auto Charge"(ParentSalesInstruction>SalesInstruction, Name, Type:enum, Amount:num, NonVATCharge:bool, PersonType:enum, InstructionState:enum, ServiceType>SalesService, Branch>Branch, SalesAccount>FinanceSalesType, NominalCode>FinanceNominalCode, Description:enum, PersonToCharge>Person, PaymentType:enum)
- ProcessCharge

**SalesAutoChargeTemplate**
- ActivateAutoChargeTemplate "Activate"
- CreateSalesAutoChargeTemplate "Create Auto Charge"(Name, Type:enum, Amount:num, NonVATCharge:bool, PersonType:enum, InstructionState:enum, ServiceType>SalesService, Branch>Branch, SalesAccount>FinanceSalesType, NominalCode>FinanceNominalCode, Description:enum, PersonToCharge>Person, PaymentType:enum)
- DeactivateAutoChargeTemplate "Deactivate"

**SalesChainBase**
- CreateSalesInstruction "Add Property to Chain"(AddressNumber, Address1, Address2, Address3, Address4, Postcode, Country:enum)
- Delete
- MergeSalesInstruction "Merge Another Chain"(Instruction>SalesInstruction)
- Order "Order Chain"(Order:enum)
- SplitChainOnInstruction "Split Chain"

**SalesEnquiry** filter: Branch>Branch, EnquiryDate:date, Type>SalesEnquiryType, Status>SalesEnquiryStatus, Source>LettingsProspectSourceType
- CreateApplicantBuyer "Convert to Applicant Buyer"
- CreateSalesInstruction "Convert to Sales Appraisal"(Branch>Branch, Service>SalesService, Vendor>SalesVendor)
- EnquiryDelete "GDPR Delete"(Confirm:bool)
- Link "Link to Sales Instruction"(Instruction>SalesInstruction)

**SalesFeature**
- QuickAddSalesFeature "Add Match Feature"(SalesInstruction>SalesInstruction, Type>SalesFeatureType, Comment)

**SalesInstruction** filter: DashboardQuery:bool, Staff>Staff, Branch>Branch, Solicitor>SalesSolicitor, Vendor>SalesVendor, States:list
- AddAppointmentSalesInstruction "Book Appointment"(DiaryControl:enum, ExtraComments, AppointmentType>DiaryAppointmentType, RemindMinsBefore:enum, Guests:refs, LettingsProperties:refs, SalesInstruction:refs)
- Advertise
- ApplyChargeDeveloper "Apply Charge - Developer"(ChargeExVAT:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date)
- ApplyChargeSecondVendor "Apply Charge - Second Vendor"(ChargeExVAT:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date)
- ApplyChargeVendor "Apply Charge - Vendor"(ChargeExVAT:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date)
- ApplyDeductionSecondVendor "Apply Deduction - Second Vendor"(ToPerson>Person, Amount:num, Desc, NominalCode>FinanceNominalCode)
- ApplyDeductionVendor "Apply Deduction - Vendor"(ToPerson>Person, Amount:num, Desc, NominalCode>FinanceNominalCode)
- ApplyRefundDeveloper "Apply Refund - Developer"(RefundExVAT:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date)
- ApplyRefundSecondVendor "Apply Refund - Second Vendor"(ChargeExVAT:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date)
- ApplyRefundVendor "Apply Refund - Vendor"(ChargeExVAT:num, SalesType>FinanceSalesType, Desc, NominalCode>FinanceNominalCode, Origin:date)
- ChangeSalesInstructionBranch "Change Branch"(NewBranch>Branch, SelectedRows:oids)
- ChangeSalesInstructionNegotiator "Change Negotiator"(NewNegotiator>Staff, SelectedRows:oids)
- CheckUPRN
- CloneSalesInstruction "Copy Sales Instruction"(ServiceType>SalesService, CopyRooms:bool, CopyFeatures:bool, CopyPhotos:bool, CopyDocuments:bool, CopyAutoCharges:bool)
- Complete
- ContractsExchanged
- CreateSalesInstruction "Create Instruction / Appraisal"(Branch>Branch, Service>SalesService, Vendor>SalesVendor, SecondVendor>SalesVendor, Title, Forename, Surname, EmailAddress, SecondTitle, SecondForename, SecondSurname, SecondEmailAddress, AddressNumber, Address1, Address2, Address3, Address4, Postcode, Uprn, PropertyDeveloper>PropertyDeveloper, EmailLetters:bool, SecondEmailLetters:bool)
- CreateSalesInstructionFromLettings "Create Lettings Property"(CreateTenancy:bool, Service>LettingsService, Landlord>LettingsLandlord)
- FallenThrough(Reason)
- FindUPRN(Postcode, AddressQuery)
- FindUPRNSelectAddress "Find UPRN - Confirm Address"(AddressChoice:enum, Candidates, SalesInstruction>SalesInstruction)
- ImportEPC(Addresses:enum)
- InstructedNotOnMarket "Instructed - Not on Market"
- LooseAppraisal "Appraisal Lost"(Reason)
- OverrideInstructionState(State:enum)
- PrintBrochure "Print Sales Brochure"(Editable:bool)
- QuickImportSalesInstructionStageOne "Quick Add Sales Instruction"(Area>PropertyArea, AreaName, Branch>Branch, PropertyURL)
- QuickImportSalesInstructionStageTwo "Quick Add Sales Instruction"(Area:oid, PhotoLinks, FloorPlanLinks, EpcLinks, Vendor1ID>SalesVendor, Vendor1Title, Vendor1Forename, Vendor1MiddleName, Vendor1Surname, Vendor1DOB:date, Vendor1Address1, Vendor1Address2, Vendor1Address3, Vendor1Address4, Vendor1Postcode, Vendor1LandPhone, Vendor1ContactEmail, Vendor1EmailLetters:bool, Vendor2ID>SalesVendor, Vendor2Title, Vendor2Forename, Vendor2MiddleName, Vendor2Surname, Vendor2DOB:date, Vendor2Address1, Vendor2Address2, Vendor2Address3, Vendor2Address4, Vendor2Postcode, Vendor2LandPhone, Vendor2ContactEmail, Vendor2EmailLetters:bool, InstructionAddressNumber, InstructionAddress1, InstructionAddress2, InstructionAddress3, InstructionAddress4, InstructionPostcode, InstructionDescription, InstructionFacilities, InstructionAdvertised:num, InstructionPOA:bool, InstructionService>SalesService, Advertise:bool, PropertyDeveloper>PropertyDeveloper)
- ReOpenAppraisal "Re-open Appraisal"(Reason)
- ResetPortalPhotos
- SalesGeo "Recalculate Geo Location"
- SendEmailTemplate(Template:enum)
- SendPropertyToRightmove
- SetHideFromOnlineBrochureSite(HideOnlineBrochure:bool)
- ShareBrochureByEmail "Share by Email"(ApplicationUser>User, Template:enum)
- ShareBrochureBySMS "Share by SMS"(ApplicationUser>User, Template:enum)
- TestZoopla "Send Data To Zoopla"
- TestZooplaDelete "Delete Data To Zoopla"
- UnAdvertise "Remove from Advertised"
- UndoContractsExchanged(Reason)
- Withdrawn(Reason)
- WonAppraisal "Appraisal Won - Instructed"

**SalesLetterAutoSend**
- QuickAddSalesLetterAutoSend "Add Auto Send Custom Letters"(Service>SalesService, Document>CustomDocumentTemplate, When:enum)

**SalesMortgageProvider** filter: County>PropertyCounty, Branch>Branch, Name, Postcode

**SalesNote**
- QuickAddSalesNote "Add Sales Note"(User>User, ChainBase>SalesChainBase, Content, NoteType>ApplicationNoteType)

**SalesOffer** filter: CompanyWideOffers:bool, DashboardFiltering:enum, Staff>Staff, Branch>Branch, State:list
- Accepted "Accept Offer - Start Sale"(Comment)
- AcceptedFallenThrough "Accepted Offer Fallen Through"(ReasonType>SalesOfferFallenThroughReasonType, Reason)
- Decline "Decline Offer"
- DeclineRevise "Decline - Make Revised Offer"(Amount:num, Fixtures, SpecialTerms, Notes)
- QuickAddSalesOffer "Add Offer"(Instruction>SalesInstruction, OfferedBy>SalesApplicantBuyer, Amount:num)
- RecordOffer(Instruction>SalesInstruction, Buyer>SalesApplicantBuyer, Amount:num, TakenAt:date, OfferType:enum, SubjectToContract:bool, SubjectToMortgage:bool, SubjectToSurvey:bool, Deposit:enum, DepositAmount:num, MortgageAmount:num, MortgageBroker>SalesMortgageProvider, MortgageLender>SalesMortgageProvider, FinancialVerified:bool, FixturesFittings, SpecialTerms, Notes)
- ReferredToVendor(Comment)
- SendEmailBuyer "Email Buyer"
- SendEmailTemplate(Template:enum)
- SendEmailVendor "Email Vendor"
- Withdraw "Withdraw Offer"(Reason)

**SalesOfferFallenThroughReasonType**
- QuickAddSalesOfferFallenThroughReasonType "Add Fallen Through Reason Type"(Name)

**SalesOfferNote**
- QuickAddSalesOfferNote "Add Sales Offer Note"(User>User, SalesOffer>SalesOffer, Content, NoteType>ApplicationNoteType)

**SalesPartExchange**
- BulkChangeCaseOwner "Change Case Owner"(SelectedRows:oids, Staff>Staff)
- ChangeCaseOwner(Staff>Staff)
- SendEmailTemplate(Template:enum)

**SalesPartExchangeDeveloper**
- SendEmailTemplate(Template:enum)

**SalesPartExchangeNote**
- QuickAddSalesPartExchangeNote "Add Sales Part Exchange Note"(User>User, SalesPartExchange>SalesPartExchange, Content, NoteType>ApplicationNoteType)

**SalesPartExchangeValuation**
- SendEmailTemplate(Template:enum)

**SalesPartExchangeValuationNote**
- QuickAddSalesPartExchangeValuationNote "Add Sales Part Exchange Valuation Note"(User>User, SalesPartExchangeValuation>SalesPartExchangeValuation, Content, NoteType>ApplicationNoteType)

**SalesProgressionItem** filter: Service>SalesService, ShowAllItems:bool, ItemState:enum
- OrderItems(ParentService>SalesService, InstructionState:enum)
- OrderItemsProcess "Order Items"(OrderItems:enum)
- QuickAddSalesProgressionItem "Add Sales Progression Checklist Item"(Service>SalesService, ApplyToState:enum, DueDateDays:int)

**SalesProgressionItemResult** filter: ShowCompanyWideItems:bool, Branch>Branch, Staff>Staff, AssignedTo>Staff, S:enum, States:list, ItemType>SalesProgressionItem
- AssignStaff(Staff>Staff)
- CompleteOnDate(Comments, CompletedOn:date)
- Completed "Mark as Completed"(Comments)
- Incomplete "Mark as Incomplete"
- QuickAddSalesProgressionItemResult "Add Todo Item"(Item>SalesProgressionItem, Instruction>SalesInstruction)
- ReSynchronizeItems "Re-Synchronize Order"(ParentSalesInstruction>SalesInstruction)

**SalesRepossession**
- BulkChangeNegotiator "Change Negotiator"(SelectedRows:oids, NewNegotitor>Staff)
- ChangeNegotiator(NewNegotitor>Staff)
- ChangePreMarketingStaff(NewStaff>Staff)
- SendEmailTemplateSelectPersonToEmail "Send Email Template"(PersonToEmail:enum)

**SalesRepossessionNote**
- QuickAddSalesRepossessionNote "Add Sales Repossession Note"(User>User, SalesRepossession>SalesRepossession, Content, NoteType>ApplicationNoteType)

**SalesService**
- CloneSalesService "Copy Service Type"(CopyProgressionItems:bool)

**SalesSolicitor** filter: County>PropertyCounty, Branch>Branch, Name

**SalesUpdate**
- AddUpdate(CreatedBy>Staff, ParentInstruction>SalesInstruction, DateOfUpdate:date, UpdateType>SalesUpdateType, AssociatedAgent>SalesAssociatedAgent, NumberOfEnquires:int, NumberOfViewings:int, Update, Recommendation)

**SalesVendor** filter: County>PropertyCounty, Branch>Branch, Name
- CreateBuyer "Create as Sales Applicant / Buyer"
- DisableOnlineBrochure
- EnableOnlineBrochure

**ScheduleTemplateItem**
- QuickAddScheduleTemplateItem "Add Payment Schedule Item"(Template>ScheduleTemplate, ChargeOn:date, ChargeableDays:int)

**Staff** filter: Branch>Branch, Surname, ShowDisabled:bool
- AMLCheckOptions(Person>User)
- AddDashboardWidgetApplicant "Add Dashboard Widget"(Template:enum)
- AddDashboardWidgetBlock "Add Dashboard Widget"(Template:enum)
- AddDashboardWidgetContractor "Add Dashboard Widget"(Template:enum)
- AddDashboardWidgetHome "Add Dashboard Widget"(Template:enum)
- AddDashboardWidgetLandlord "Add Dashboard Widget"(Template:enum)
- AddDashboardWidgetProperty "Add Dashboard Widget"(Template:enum)
- AddDashboardWidgetSalesApplicantBuyer "Add Dashboard Widget"(Template:enum)
- AddDashboardWidgetTenancy "Add Dashboard Widget"(Template:enum)
- AddDashboardWidgetTenant "Add Dashboard Widget"(Template:enum)
- AddDashboardWidgetVendor "Add Dashboard Widget"(Template:enum)
- DeleteEntry "Delete Documentation Signature"
- DisableOutOffice "Disable Out of Office"
- DisableTwoFactorAuth "Disable Two Factor Authentification"
- Download "Download Documentation Signature"
- EnableOutOffice "Enable Out of Office"(Subject, OutOfficeBody, OutOfOfficeSMS)
- GetCalmonySetupLink "Get Calmony Set-up Link"(Email, SendEmail:bool)
- InTrayCounts "In-Tray Counts"(Branch>Branch)
- MessagingOptions
- RemoveMasterUsersFromCRM "Remove Master Users / Fix Neg App"
- RemoveSingleSignOn
- ResetCRM
- ResetPassword(Password, ReEnterPassword, Clear2FA:bool)
- SendSingleSignOnEmail "Send Single Sign-on email"(MessageOID:oid, From:enum, ToPeople:refs, CCPeople:refs, Subject, Message)
- SentMessages(FromDate:date, ToDate:date, MessageType:enum)
- SetStaffEmailSignature(EmailSignatureHtml)
- Upload "Upload Documentation Signature"(FileUpload:enum)
- UploadHTMLSignature(NewSignatureContent)

**StandardDocument**
- DownloadDocument

**SystemLetterTemplate** filter: Branch>Branch, LetterType:enum, ServiceType>LettingsService, TenancyType>LettingsTenancyType
- AddService "Add Service / Tenancy Type Template"(Branch>Branch, Letter:enum, Service>LettingsService, Type>LettingsTenancyType)
- CopyToAllBranches "Copy Template to All Branches"(SourceBranch>Branch, Letter:enum, Service>LettingsService, Type>LettingsTenancyType)
- DownloadExample "Download Example File"
- DownloadTemplate "Download Template File"
- UploadTemplate "Upload Template File"(UploadedFiles:enum)

**User**
- AddCRMUser "Add User to Group"(User>User)
- AddTestCreditCheckItem(CheckData)
- AmlCheckRequired "Change AML Check Required"(Required:bool, Reason)
- ClearSecurityQuestions
- CreateManualCredasCheck "Manual AML & ID Check (No Liveness)"(DocumentType:enum, StoredDocument:enum)
- DisableOnlineLogin
- EnableOnlineLogin(Email, Person>User)
- GDPRBulkDelete "Bulk Anonymise / Delete"(Branch>Branch, Clean:enum, Before:date, Confirm:bool)
- GDPRDeletion "GDPR Anonymise / Delete"(Confirm:bool)
- GDPRLogin "Send Consent Request"(SelectedRows:oids)
- GDPRMultiSelectDelete "GDPR Anonymise / Delete"(SelectedRows:oids, Confirm:bool)
- GDPRResetPassword "Send Login Request"
- Link "Link CRM Person"(Person>User)
- PerformALMCheck "AML, R2R & ID Check"(CheckType:enum, EmailTemplate:enum, SmsTemplate:enum)
- PerformALMCheckProcess "AML, R2R & ID Check"(CheckType>CredasCheckType, EmailTemplate>ApplicationEmailTemplate, SmsTemplate>ApplicationSMSTemplate, From:enum, EmailTemplateSubject, EmailTemplateContent, SmsTemplateContent, IdVerification:bool, StandardChecks:bool, InternationalSanctionsPEP:bool, CreditStatus:bool, BankAccountCheck:bool, OwnershipCheck:bool)
- PerformAMLCheckV2 "AML, R2R & ID Check"(CheckType:enum, EmailTemplate:enum, SmsTemplate:enum)
- PerformAMLCheckV2Process "AML, R2R & ID Check"(CheckType>CredasCheckTypeV2, EmailTemplate>ApplicationEmailTemplate, SmsTemplate>ApplicationSMSTemplate, From:enum, EmailTemplateSubject, EmailTemplateContent, SmsTemplateContent, AddressDOBMortality:bool, InternationalScreening:bool, BankAccountCheck:bool, LandRegistryCheck:bool)
- PerformCreditCheck "Credit Check"(Forename, MiddleName, Surname, Address1, Address2, Address3, City, Postcode, County, Country)
- RecordCall "Record Phone Call"(CallType:enum, Comments)
- RemoveCRM "Remove from Group"
- SendAMLCheck "AML, R2R & ID Check"(CheckType>CredasCheckTypeV2, EmailTemplate>ApplicationEmailTemplate, SmsTemplate>ApplicationSMSTemplate, From:enum, EmailTemplateSubject, EmailTemplateContent, SmsTemplateContent, AddressDOBMortality:bool, InternationalScreening:bool, BankAccountCheck:bool, LandRegistryCheck:bool)
- SendEmailTemplate(AdditionalObjectsRequiringNotes, Template:enum)
- SendEmailTemplateProcess "Send Email"(MessageOID:oid, EmailTemplate>ApplicationEmailTemplate, AdditionalObjectsRequiringNotes, From:enum, ToPeople:refs, CCPeople:refs, AutoCC:bool, BCCPeople:refs, UploadedFiles:enum, Subject, Message)
- SendSMSTemplate(Template:enum)
- SendSMSTemplateProcess "Send SMS"(MessageOID:oid, SMSTemplate>ApplicationSMSTemplate, From:enum, ToNumbers:refs, Message:enum)
- SetContactDetails(EmailAddress, MobilePhone)
- UpdateEmailAddress "Update CRM EMail Address"(NewEmailAddress)
- WriteLetter "Write a Letter"(Stage:enum, LetterType:enum, RecipientOverride:multi, SendByEmail:bool, Content)
