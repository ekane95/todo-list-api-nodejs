# Todo List API (Node.js + Express)

Small Todo List API using Express and a simple JSON file store. Intended for local development and easy containerization (for example, AWS Fargate).

## Features

- List todos, fetch single todo, create todos, mark complete.
- File-backed storage: `store/todos.json` (atomic writes).
- Accepts JSON and form-encoded bodies.

## Quick start

Install dependencies:

```bash
npm install
```

Run the server:

```bash
npm start
```

Default port: `3001` (override with `PORT` env var).

## Endpoints

- GET / - health check
- GET /todos - list all todos
  - optional query `showpending=true` or `showpending=1` will return only incomplete todos
- GET /todos/:id - get a single todo
- POST /todos - create a todo
  - accepts JSON `{ "name": "..." }` or `{ "title": "..." }` (also accepts form-encoded)
  - returns `201` with `{ status: 'ok', todo }`
- PUT /todos/:id/complete - mark a todo complete
  - returns `{ status: 'ok', todo }`

## Git / Deployment

To initialize a git repo and push to the provided GitHub URL:

```bash
git init -b main
git add .
git commit -m "Initial commit: todo-list API"
git remote add origin https://github.com/ekane95/todo-list-api-nodejs.git
git push -u origin main
```

If your GitHub repo already exists, this will push to it. If not, create the repo on GitHub first or push to a new remote.

## Notes

For production or concurrent writes consider using a small database (SQLite, PostgreSQL) instead of a JSON file.
