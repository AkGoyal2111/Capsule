# Example Solutions

Reference solutions for the problems loaded by `backend/npm run seed`. Use them to smoke-test the
execution pipeline once Docker, MongoDB, and Redis are running.

| File                    | Problem slug        | Language   | Expected verdict |
| ----------------------- | ------------------- | ---------- | ---------------- |
| `sum-two-numbers.py`    | `sum-two-numbers`   | python     | Accepted         |
| `reverse-string.js`     | `reverse-string`    | javascript | Accepted         |
| `fibonacci.cpp`         | `fibonacci`         | cpp        | Accepted         |

### Submit via the API

```bash
curl -s http://localhost:4000/api/submissions \
  -H 'content-type: application/json' \
  -d "{\"problemSlug\":\"sum-two-numbers\",\"language\":\"python\",\"source\":\"$(cat examples/sum-two-numbers.py | sed 's/\"/\\\\\"/g')\"}"
```

Then poll `GET /api/submissions/:id`, or watch the verdict update live in the web UI.
