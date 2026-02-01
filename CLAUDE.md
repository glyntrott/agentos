# Eisenhower Matrix Todo App

## Project Overview
A vanilla JavaScript web application for task management using the Eisenhower Matrix methodology. Tasks are categorized by urgency and importance into four quadrants:
- **Do First** (Urgent & Important)
- **Schedule** (Important, Not Urgent)
- **Delegate** (Urgent, Not Important)
- **Eliminate** (Not Urgent or Important)

## Technology Stack
- **HTML5** - Structure (`index.html`)
- **CSS3** - Styling with CSS custom properties (`styles.css`)
- **Vanilla JavaScript (ES6)** - Application logic (`app.js`)
- **LocalStorage API** - Data persistence

## Project Structure
```
/
├── index.html      # Main HTML document with modal forms
├── app.js          # Application logic, state management, CRUD operations
├── styles.css      # Styling and theming
└── CLAUDE.md       # This file
```

## Development

### Running the App
No build step required. Simply open `index.html` in a modern web browser:
```bash
# Using Python's built-in server (recommended for development)
python3 -m http.server 8000
# Then open http://localhost:8000

# Or open directly in browser
open index.html  # macOS
xdg-open index.html  # Linux
```

### Code Architecture
- **State-driven rendering**: UI rebuilds on every state change
- **Single source of truth**: `todos` and `people` arrays in `app.js`
- **LocalStorage sync**: Automatic persistence on state changes
- **Event delegation**: Modal and form handling via event listeners

### Key Functions in app.js
- `renderTodos()` - Renders all todos to their respective quadrants
- `addTodo()` / `updateTodo()` / `deleteTodo()` - CRUD operations
- `saveTodos()` / `loadTodos()` - LocalStorage persistence
- `escapeHtml()` - XSS prevention for user input

## Conventions
- Use vanilla JavaScript (no frameworks)
- Maintain HTML escaping for all user-generated content
- Follow existing code style (4-space indentation)
- Test in browser after changes
- Keep the app dependency-free

## Testing
Manual testing in browser:
1. Add/edit/delete tasks
2. Toggle completion status
3. Filter by person
4. Verify LocalStorage persistence (refresh page)
5. Test keyboard shortcuts (Escape to close modals, Ctrl/Cmd+N for new task)
