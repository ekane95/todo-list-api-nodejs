const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;
const TODOS_FILE = path.join(__dirname, 'store', 'todos.json');

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

async function readTodos() {
    try {
        const data = await fs.promises.readFile(TODOS_FILE, 'utf8');
        if (!data) return [];
        const clean = data.replace(/^\uFEFF/, '');
        return JSON.parse(clean);
    } catch (err) {
        if (err && err.code === 'ENOENT') return [];
        throw err;
    }
}

app.get('/', (req, res) => res.send('Todo List API is running'));
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));



app.get('/todos', async (req, res) => {
    try {
        const { showpending } = req.query;
        let list = await readTodos();

        // If showpending is provided and truthy, return only todos that are not complete
        if (typeof showpending !== 'undefined') {
            const val = String(showpending).toLowerCase();
            const truthy = ['1', 'true'].includes(val);
            if (truthy) {
                list = list.filter(t => !t.complete);
            }
        }

        return res.json(list);
    } catch (err) {
        if (err.code === 'ENOENT') return res.json([]);
        console.error('Failed to read todos:', err);
        return res.status(500).json({ error: 'Failed to read todos' });
    }
});

// Create a new todo
app.post('/todos', async (req, res) => {
    try {
        const body = req.body || {};
        // Accept either `name` (store field) or `title` from clients
        const name = typeof body.name === 'string' && body.name.trim()
            ? body.name.trim()
            : (typeof body.title === 'string' && body.title.trim() ? body.title.trim() : null);

        if (!name) return res.status(400).json({ error: 'Missing todo name/title' });

        const list = await readTodos();
        // compute next numeric id
        const maxId = list.reduce((acc, t) => {
            const n = Number(t.id) || 0;
            return n > acc ? n : acc;
        }, 0);
        const nextId = maxId + 1;

        const todo = { id: nextId, name, complete: false };
        list.push(todo);

        const tmp = TODOS_FILE + '.tmp';
        await fs.promises.writeFile(tmp, JSON.stringify(list, null, 2), 'utf8');
        await fs.promises.rename(tmp, TODOS_FILE);

        return res.status(201).json({ status: 'ok', todo });
    } catch (e) {
        console.error('Failed to create todo:', e);
        return res.status(500).json({ error: 'Failed to create todo' });
    }
});

app.get('/todos/:id', async (req, res) => {
    const { id } = req.params;
    try {
        const list = await readTodos();
        const todo = list.find(t => String(t.id) === String(id));
        if (!todo) return res.status(404).json({ error: 'Todo not found' });
        return res.json(todo);
    } catch (err) {
        console.error('Failed to read todo:', err);
        return res.status(500).json({ error: 'Failed to read todo' });
    }
});

app.put('/todos/:id/complete', async (req, res) => {
    const { id } = req.params;
    try {
        const list = await readTodos();
        const idx = list.findIndex(t => String(t.id) === String(id));
        if (idx === -1) return res.status(404).json({ error: 'Todo not found' });
        if (list[idx].complete) return res.status(200).json({ status: 'ok', todo: list[idx] });
        list[idx].complete = true;
        const tmp = TODOS_FILE + '.tmp';
        await fs.promises.writeFile(tmp, JSON.stringify(list, null, 2), 'utf8');
        await fs.promises.rename(tmp, TODOS_FILE);
        return res.status(200).json({ status: 'ok', todo: list[idx] });
    } catch (e) {
        if (e.code === 'ENOENT') return res.status(404).json({ error: 'Todo not found' });
        console.error('Failed to save after PUT:', e);
        return res.status(500).json({ error: 'Failed to persist todo' });
    }
});

