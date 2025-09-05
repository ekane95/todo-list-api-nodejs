// Simple todo-list API (modernized)
// - Uses async/await and fs.promises
// - Uses express.json() (built-in parser)
// - Loads store/todos.json on startup (if present) and keeps an in-memory copy
// - Persists changes atomically (write to temp file then rename)
// - UTF-8 is the default for string <-> file conversions in Node when using strings

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;
const TODOS_FILE = path.join(__dirname, 'store', 'todos.json');

// Middleware
app.use(cors());
app.use(express.json()); // modern built-in body parser

// In-memory store (loaded from TODOS_FILE at startup)
let todos = [];

// Write queue to serialize disk writes and avoid concurrent write races.
// Uses a simple promise chain as a lightweight mutex.
let writeLock = Promise.resolve();
async function atomicWrite(list) {
    const tmp = TODOS_FILE + '.tmp';
    const json = JSON.stringify(list, null, 2);
    await fs.promises.writeFile(tmp, json, 'utf8');
    await fs.promises.rename(tmp, TODOS_FILE);
}
function queuedSave(list) {
    const next = writeLock.then(() => atomicWrite(list));
    // ensure chain continues even if this write fails
    writeLock = next.catch(() => undefined);
    return next;
}

// NOTE: load/save helpers and initialisation are created lazily inside
// the GET /todos route below and exposed via app.locals.saveTodos so other
// routes can persist changes. This keeps the implementation self-contained
// while allowing other handlers to call the save function when available.

// Routes
app.get('/todos', (req, res) => {
    // Lazily define helpers inside this route so all logic stays in one place
    // Helper: load todos from disk (if file missing -> empty array)
    async function loadTodos() {
        try {
            const data = await fs.promises.readFile(TODOS_FILE, 'utf8');
            if (!data) return [];
            // strip optional BOM and parse
            const clean = data.replace(/^\uFEFF/, '');
            return JSON.parse(clean);
        } catch (err) {
            if (err.code === 'ENOENT') return [];
            throw err;
        }
    }

    // Helper: atomic write (write to temp then rename)
    async function saveTodos(list) {
        const tmp = TODOS_FILE + '.tmp';
        const json = JSON.stringify(list, null, 2);
        // write then rename to avoid partial writes
        await fs.promises.writeFile(tmp, json, 'utf8');
        await fs.promises.rename(tmp, TODOS_FILE);
    }

    // Expose saveTodos so other routes can persist changes after this
    // GET has initialized the helpers.
    app.locals.saveTodos = saveTodos;

    // Initialize in-memory todos from disk if not already loaded
    (async () => {
        if (todos.length === 0) {
            try {
                todos = await loadTodos();
                console.log(`Loaded ${todos.length} todos from disk`);
            } catch (e) {
                console.error('Failed to load todos:', e);
                return res.status(500).json({ error: 'Failed to load todos' });
            }
        }
        // Express will send JSON with UTF-8 by default
        return res.json(todos);
    })();
});




// PUT /todos/:id
// Detailed explanation:
// - Purpose: update an existing todo identified by the `id` URL parameter.
// - Partial updates supported: the handler accepts `title` and/or `completed` in the
//   request body and updates only the fields provided (non-destructive).
// - ID handling: the `id` parameter is compared as a string to support numeric or
//   string ids; ensure clients send the correct id format. We use strict lookup
//   to find the first matching todo and modify it in-place in the in-memory array.
// - Validation: this handler performs minimal validation (presence of the todo).
//   For production, validate input types/lengths and return 422 for invalid payloads.
// - Persistence: after updating the in-memory item we persist the full list to disk
//   using the `saveTodos` helper (exposed on app.locals or closed over) and return
//   the updated resource. If persistence fails, a 500 is returned and the in-memory
//   change may still have been applied; consider transactional or rollback logic
//   if atomicity is required.
// - Concurrency: this simple implementation is not safe for concurrent writers
//   (simultaneous requests could interleave). For high concurrency, use a proper
//   database or add mutex/lock around read-modify-write operations.
// - Responses: 200 returns the updated todo; 404 if not found; 500 if persisting fails.
app.put('/todos/:id', async (req, res) => {
    const { id } = req.params;
    const { title, completed } = req.body || {};

    const todo = todos.find(t => String(t.id) === String(id));

    if (!todo) return res.status(404).json({ error: 'Todo not found' });
    if (title !== undefined) todo.title = title;
    if (completed !== undefined) todo.completed = !!completed;

    try {
        await queuedSave(todos);
        return res.json(todo);
    } catch (e) {
        console.error('Failed to save after PUT:', e);
        return res.status(500).json({ error: 'Failed to persist todo' });
    }
});







app.post('/todos', async (req, res) => {
    const { title } = req.body || {};
    if (!title) return res.status(400).json({ error: 'Title is required' });
    const todo = { id: Date.now(), title, completed: false };
    todos.push(todo);
    try {
        await queuedSave(todos);
        return res.status(201).json(todo);
    } catch (e) {
        console.error('Failed to save after POST:', e);
        return res.status(500).json({ error: 'Failed to persist todo' });
    }
});


app.delete('/todos/:id', async (req, res) => {
    const { id } = req.params;
    const idx = todos.findIndex(t => String(t.id) === String(id));
    if (idx === -1) return res.status(404).json({ error: 'Todo not found' });
    todos.splice(idx, 1);
    try {
        await queuedSave(todos);
        return res.status(204).send();
    } catch (e) {
        console.error('Failed to save after DELETE:', e);
        return res.status(500).json({ error: 'Failed to persist todo' });
    }
});

// Health check for container platforms
app.get('/', (req, res) => res.send('Todo List API is running'));

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
