// Eisenhower Matrix Todo App

// State Management
const state = {
    todos: [],
    people: [],
    currentFilter: '',
    editingTodoId: null
};

// DOM Elements
const elements = {
    addTodoBtn: document.getElementById('addTodoBtn'),
    personFilter: document.getElementById('personFilter'),
    todoModal: document.getElementById('todoModal'),
    todoForm: document.getElementById('todoForm'),
    modalTitle: document.getElementById('modalTitle'),
    closeModal: document.getElementById('closeModal'),
    cancelBtn: document.getElementById('cancelBtn'),
    todoId: document.getElementById('todoId'),
    todoTitle: document.getElementById('todoTitle'),
    todoDescription: document.getElementById('todoDescription'),
    isUrgent: document.getElementById('isUrgent'),
    isImportant: document.getElementById('isImportant'),
    assignedPerson: document.getElementById('assignedPerson'),
    dueDate: document.getElementById('dueDate'),
    addPersonBtn: document.getElementById('addPersonBtn'),
    personModal: document.getElementById('personModal'),
    personForm: document.getElementById('personForm'),
    closePersonModal: document.getElementById('closePersonModal'),
    cancelPersonBtn: document.getElementById('cancelPersonBtn'),
    personName: document.getElementById('personName'),
    lists: {
        'urgent-important': document.getElementById('urgent-important-list'),
        'important': document.getElementById('important-list'),
        'urgent': document.getElementById('urgent-list'),
        'neither': document.getElementById('neither-list')
    }
};

// Utility Functions
function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function formatDate(dateString) {
    if (!dateString) return null;
    const date = new Date(dateString);
    const options = { month: 'short', day: 'numeric' };
    return date.toLocaleDateString('en-US', options);
}

function isOverdue(dateString) {
    if (!dateString) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dueDate = new Date(dateString);
    return dueDate < today;
}

function isToday(dateString) {
    if (!dateString) return false;
    const today = new Date();
    const dueDate = new Date(dateString);
    return today.toDateString() === dueDate.toDateString();
}

function getQuadrant(isUrgent, isImportant) {
    if (isUrgent && isImportant) return 'urgent-important';
    if (isImportant && !isUrgent) return 'important';
    if (isUrgent && !isImportant) return 'urgent';
    return 'neither';
}

// Storage Functions
function loadFromStorage() {
    try {
        const todosData = localStorage.getItem('eisenhower-todos');
        const peopleData = localStorage.getItem('eisenhower-people');

        if (todosData) {
            state.todos = JSON.parse(todosData);
        }
        if (peopleData) {
            state.people = JSON.parse(peopleData);
        }
    } catch (e) {
        console.error('Error loading from storage:', e);
        state.todos = [];
        state.people = [];
    }
}

function saveToStorage() {
    try {
        localStorage.setItem('eisenhower-todos', JSON.stringify(state.todos));
        localStorage.setItem('eisenhower-people', JSON.stringify(state.people));
    } catch (e) {
        console.error('Error saving to storage:', e);
    }
}

// Sort todos by due date (ascending), then by created date (oldest first = recent at bottom)
function sortTodos(todos) {
    return [...todos].sort((a, b) => {
        // Both have due dates
        if (a.dueDate && b.dueDate) {
            return new Date(a.dueDate) - new Date(b.dueDate);
        }
        // Only a has due date - a comes first
        if (a.dueDate && !b.dueDate) {
            return -1;
        }
        // Only b has due date - b comes first
        if (!a.dueDate && b.dueDate) {
            return 1;
        }
        // Neither has due date - sort by created date (oldest first, recent at bottom)
        return new Date(a.createdAt) - new Date(b.createdAt);
    });
}

// Render Functions
function renderTodos() {
    // Clear all lists
    Object.values(elements.lists).forEach(list => {
        list.innerHTML = '';
    });

    // Group todos by quadrant
    const quadrants = {
        'urgent-important': [],
        'important': [],
        'urgent': [],
        'neither': []
    };

    // Filter and group
    state.todos.forEach(todo => {
        const quadrant = getQuadrant(todo.isUrgent, todo.isImportant);

        // Apply person filter
        if (state.currentFilter && todo.assignedPerson !== state.currentFilter) {
            return;
        }

        quadrants[quadrant].push(todo);
    });

    // Sort and render each quadrant
    Object.entries(quadrants).forEach(([quadrant, todos]) => {
        const sortedTodos = sortTodos(todos);
        const list = elements.lists[quadrant];

        if (sortedTodos.length === 0) {
            list.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon">📋</div>
                    <p>No tasks here</p>
                </div>
            `;
            return;
        }

        sortedTodos.forEach(todo => {
            list.appendChild(createTodoElement(todo));
        });
    });
}

function createTodoElement(todo) {
    const div = document.createElement('div');
    div.className = `todo-item${todo.completed ? ' completed' : ''}`;
    div.dataset.id = todo.id;

    const dueDateClass = todo.dueDate
        ? (isOverdue(todo.dueDate) ? 'overdue' : (isToday(todo.dueDate) ? 'today' : ''))
        : '';

    const personName = todo.assignedPerson
        ? state.people.find(p => p.id === todo.assignedPerson)?.name
        : null;

    div.innerHTML = `
        <div class="todo-item-header">
            <input type="checkbox" class="todo-checkbox" ${todo.completed ? 'checked' : ''}>
            <span class="todo-title">${escapeHtml(todo.title)}</span>
            <div class="priority-indicators">
                ${todo.isUrgent ? '<span class="priority-badge urgent" title="Urgent">U</span>' : ''}
                ${todo.isImportant ? '<span class="priority-badge important" title="Important">I</span>' : ''}
            </div>
            <div class="todo-actions">
                <button class="todo-action-btn edit" title="Edit">✏️</button>
                <button class="todo-action-btn delete" title="Delete">🗑️</button>
            </div>
        </div>
        ${todo.description ? `<p class="todo-description">${escapeHtml(todo.description)}</p>` : ''}
        <div class="todo-meta">
            ${personName ? `<span class="todo-tag person">👤 ${escapeHtml(personName)}</span>` : ''}
            ${todo.dueDate ? `<span class="todo-tag due-date ${dueDateClass}">📅 ${formatDate(todo.dueDate)}</span>` : ''}
        </div>
    `;

    // Event listeners
    const checkbox = div.querySelector('.todo-checkbox');
    checkbox.addEventListener('change', () => toggleTodo(todo.id));

    const editBtn = div.querySelector('.edit');
    editBtn.addEventListener('click', () => openEditModal(todo.id));

    const deleteBtn = div.querySelector('.delete');
    deleteBtn.addEventListener('click', () => deleteTodo(todo.id));

    return div;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function renderPeopleSelects() {
    const options = state.people.map(person =>
        `<option value="${person.id}">${escapeHtml(person.name)}</option>`
    ).join('');

    elements.assignedPerson.innerHTML = `<option value="">Unassigned</option>${options}`;
    elements.personFilter.innerHTML = `<option value="">All People</option>${options}`;

    // Restore filter selection
    elements.personFilter.value = state.currentFilter;
}

// CRUD Operations
function addTodo(todoData) {
    const todo = {
        id: generateId(),
        title: todoData.title,
        description: todoData.description || '',
        isUrgent: todoData.isUrgent || false,
        isImportant: todoData.isImportant || false,
        assignedPerson: todoData.assignedPerson || '',
        dueDate: todoData.dueDate || '',
        completed: false,
        createdAt: new Date().toISOString()
    };

    state.todos.push(todo);
    saveToStorage();
    renderTodos();
}

function updateTodo(id, todoData) {
    const index = state.todos.findIndex(t => t.id === id);
    if (index !== -1) {
        state.todos[index] = {
            ...state.todos[index],
            ...todoData
        };
        saveToStorage();
        renderTodos();
    }
}

function deleteTodo(id) {
    if (confirm('Are you sure you want to delete this task?')) {
        state.todos = state.todos.filter(t => t.id !== id);
        saveToStorage();
        renderTodos();
    }
}

function toggleTodo(id) {
    const todo = state.todos.find(t => t.id === id);
    if (todo) {
        todo.completed = !todo.completed;
        saveToStorage();
        renderTodos();
    }
}

// Person Management
function addPerson(name) {
    const person = {
        id: generateId(),
        name: name.trim()
    };

    state.people.push(person);
    saveToStorage();
    renderPeopleSelects();
    return person;
}

function deletePerson(id) {
    // Check if person is assigned to any todos
    const assignedTodos = state.todos.filter(t => t.assignedPerson === id);

    if (assignedTodos.length > 0) {
        if (!confirm(`This person is assigned to ${assignedTodos.length} task(s). Removing them will unassign those tasks. Continue?`)) {
            return;
        }
        // Unassign todos
        assignedTodos.forEach(todo => {
            todo.assignedPerson = '';
        });
    }

    state.people = state.people.filter(p => p.id !== id);

    // Reset filter if the deleted person was selected
    if (state.currentFilter === id) {
        state.currentFilter = '';
    }

    saveToStorage();
    renderPeopleSelects();
    renderTodos();
}

// Modal Functions
function openAddModal() {
    state.editingTodoId = null;
    elements.modalTitle.textContent = 'Add New Task';
    elements.todoForm.reset();
    elements.todoModal.classList.add('active');
    elements.todoTitle.focus();
}

function openEditModal(id) {
    const todo = state.todos.find(t => t.id === id);
    if (!todo) return;

    state.editingTodoId = id;
    elements.modalTitle.textContent = 'Edit Task';

    elements.todoTitle.value = todo.title;
    elements.todoDescription.value = todo.description || '';
    elements.isUrgent.checked = todo.isUrgent;
    elements.isImportant.checked = todo.isImportant;
    elements.assignedPerson.value = todo.assignedPerson || '';
    elements.dueDate.value = todo.dueDate || '';

    elements.todoModal.classList.add('active');
    elements.todoTitle.focus();
}

function closeModal() {
    elements.todoModal.classList.remove('active');
    state.editingTodoId = null;
}

function openPersonModal() {
    elements.personForm.reset();
    elements.personModal.classList.add('active');
    elements.personName.focus();
}

function closePersonModal() {
    elements.personModal.classList.remove('active');
}

// Event Handlers
function handleTodoSubmit(e) {
    e.preventDefault();

    const todoData = {
        title: elements.todoTitle.value.trim(),
        description: elements.todoDescription.value.trim(),
        isUrgent: elements.isUrgent.checked,
        isImportant: elements.isImportant.checked,
        assignedPerson: elements.assignedPerson.value,
        dueDate: elements.dueDate.value
    };

    if (!todoData.title) {
        alert('Please enter a task title');
        return;
    }

    if (state.editingTodoId) {
        updateTodo(state.editingTodoId, todoData);
    } else {
        addTodo(todoData);
    }

    closeModal();
}

function handlePersonSubmit(e) {
    e.preventDefault();

    const name = elements.personName.value.trim();
    if (!name) {
        alert('Please enter a person name');
        return;
    }

    // Check for duplicate names
    if (state.people.some(p => p.name.toLowerCase() === name.toLowerCase())) {
        alert('A person with this name already exists');
        return;
    }

    const newPerson = addPerson(name);

    // If we're in the todo modal, select the new person
    if (elements.todoModal.classList.contains('active')) {
        elements.assignedPerson.value = newPerson.id;
    }

    closePersonModal();
}

function handleFilterChange() {
    state.currentFilter = elements.personFilter.value;
    renderTodos();
}

// Initialize Event Listeners
function initEventListeners() {
    // Add todo button
    elements.addTodoBtn.addEventListener('click', openAddModal);

    // Todo form
    elements.todoForm.addEventListener('submit', handleTodoSubmit);
    elements.closeModal.addEventListener('click', closeModal);
    elements.cancelBtn.addEventListener('click', closeModal);

    // Person modal
    elements.addPersonBtn.addEventListener('click', openPersonModal);
    elements.personForm.addEventListener('submit', handlePersonSubmit);
    elements.closePersonModal.addEventListener('click', closePersonModal);
    elements.cancelPersonBtn.addEventListener('click', closePersonModal);

    // Filter
    elements.personFilter.addEventListener('change', handleFilterChange);

    // Close modals on background click
    elements.todoModal.addEventListener('click', (e) => {
        if (e.target === elements.todoModal) closeModal();
    });
    elements.personModal.addEventListener('click', (e) => {
        if (e.target === elements.personModal) closePersonModal();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // Escape to close modals
        if (e.key === 'Escape') {
            if (elements.personModal.classList.contains('active')) {
                closePersonModal();
            } else if (elements.todoModal.classList.contains('active')) {
                closeModal();
            }
        }

        // Ctrl/Cmd + N to add new todo
        if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
            e.preventDefault();
            if (!elements.todoModal.classList.contains('active')) {
                openAddModal();
            }
        }
    });
}

// Initialize App
function init() {
    loadFromStorage();
    renderPeopleSelects();
    renderTodos();
    initEventListeners();

    // Add some sample data if empty (for demo purposes)
    if (state.todos.length === 0 && state.people.length === 0) {
        // Add sample people
        addPerson('John');
        addPerson('Sarah');
        addPerson('Mike');

        // Add sample todos
        const sampleTodos = [
            {
                title: 'Prepare quarterly report',
                description: 'Q4 financial summary due to board',
                isUrgent: true,
                isImportant: true,
                assignedPerson: state.people[0].id,
                dueDate: getTodayDate()
            },
            {
                title: 'Strategic planning session',
                description: 'Plan next year goals and objectives',
                isUrgent: false,
                isImportant: true,
                assignedPerson: state.people[1].id,
                dueDate: getFutureDate(7)
            },
            {
                title: 'Reply to vendor emails',
                description: 'Multiple vendors waiting for response',
                isUrgent: true,
                isImportant: false,
                assignedPerson: state.people[2].id,
                dueDate: getTodayDate()
            },
            {
                title: 'Organize desk drawers',
                description: '',
                isUrgent: false,
                isImportant: false,
                assignedPerson: '',
                dueDate: ''
            },
            {
                title: 'Client presentation',
                description: 'Final review and practice run',
                isUrgent: true,
                isImportant: true,
                assignedPerson: state.people[0].id,
                dueDate: getFutureDate(2)
            },
            {
                title: 'Learn new framework',
                description: 'Upskill on React/Vue',
                isUrgent: false,
                isImportant: true,
                assignedPerson: state.people[1].id,
                dueDate: ''
            }
        ];

        sampleTodos.forEach(todo => addTodo(todo));
    }
}

// Helper functions for sample data
function getTodayDate() {
    return new Date().toISOString().split('T')[0];
}

function getFutureDate(days) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return date.toISOString().split('T')[0];
}

// Start the app
document.addEventListener('DOMContentLoaded', init);
