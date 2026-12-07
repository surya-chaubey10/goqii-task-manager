# Task 7 — AI Feature Documentation (Google Gemini)

## Feature Overview
**"AI Smart Task Draft"** allows an authenticated user to type a natural-language task request (for example: *"Prepare MySQL EXPLAIN report by Friday high priority"*) and automatically convert it into validated structured task fields (`title`, `description`, `status`, `priority`, `due_date`) in the React Create Task modal.

## Backend Implementation
- **Endpoint:** `POST /api/ai/assist-task` (protected by `auth:sanctum`)
- **Controller:** [`AiAssistController.php`](../backend/app/Http/Controllers/Api/AiAssistController.php)
- **Service:** [`GeminiTaskService.php`](../backend/app/Services/GeminiTaskService.php)
- **Model & Config:** Uses `GEMINI_API_KEY` and `GEMINI_MODEL` (default `gemini-2.5-flash`) from `backend/.env` via `config/services.php`.

## Prompt Used
For `mode = "parse"`, the backend sends the following `systemInstruction` along with today's server date so relative deadlines ("tomorrow", "Friday") resolve accurately:

```text
You convert natural-language task descriptions into structured JSON.
Today's date is {YYYY-MM-DD}.
Return ONLY valid JSON with keys:
title (max 150 chars), description (concise details or empty string),
status ('todo', 'in-progress', or 'done'),
priority ('low', 'medium', or 'high'),
due_date (YYYY-MM-DD or null).
```

`generationConfig.responseMimeType` is set to `application/json` with `temperature: 0.2` to enforce deterministic JSON output.

## Response Parsing & Validation
1. Extract `candidates[0].content.parts[0].text` from the Gemini REST API JSON response.
2. Decode with `json_decode($rawText, true)` and verify an associative array is returned.
3. Sanitize and clamp fields:
   - `title` truncated safely to `150` chars.
   - `status` validated against `['todo', 'in-progress', 'done']` (defaults to `'todo'`).
   - `priority` validated against `['low', 'medium', 'high']` (defaults to `'medium'`).
   - `due_date` verified against `/^\d{4}-\d{2}-\d{2}$/` (otherwise `null`).
4. In React (`TasksPage.jsx`), the parsed object pre-fills `TaskFormModal` so the user can review/edit before saving to `POST /api/tasks`.
5. If `GEMINI_API_KEY` is omitted, the endpoint fails explicitly with HTTP `503` without breaking core Task CRUD functionality.
