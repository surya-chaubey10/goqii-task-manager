<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Task 7 Bonus: Integrates Google Gemini API for natural-language task parsing
 * and smart priority/description suggestions.
 */
class GeminiTaskService
{
    public function assistTask(string $promptText, string $mode = 'parse'): array
    {
        $apiKey = (string) config('services.gemini.api_key');
        $model = (string) config('services.gemini.model', 'gemini-2.5-flash');

        if ($apiKey === '') {
            throw new RuntimeException('GEMINI_API_KEY is not configured in backend/.env.');
        }

        $today = now()->toDateString();
        $systemInstruction = match ($mode) {
            'suggest' => "You are a productivity assistant. Given a task title/notes, suggest the best priority ('low', 'medium', or 'high'), a concise 1-2 sentence actionable description, and an optional due_date (YYYY-MM-DD, today is {$today}) if implied. Return ONLY valid JSON with keys: title, description, priority, status ('todo'), due_date (string or null).",
            default => "You convert natural-language task descriptions into structured JSON. Today's date is {$today}. Return ONLY valid JSON with keys: title (max 150 chars), description (concise details or empty string), status ('todo', 'in-progress', or 'done'), priority ('low', 'medium', or 'high'), due_date (YYYY-MM-DD or null).",
        };

        $endpoint = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent";

        $response = Http::timeout(20)
            ->withHeaders(['Content-Type' => 'application/json'])
            ->post("{$endpoint}?key={$apiKey}", [
                'systemInstruction' => [
                    'parts' => [['text' => $systemInstruction]],
                ],
                'contents' => [
                    [
                        'role' => 'user',
                        'parts' => [['text' => $promptText]],
                    ],
                ],
                'generationConfig' => [
                    'responseMimeType' => 'application/json',
                    'temperature' => 0.2,
                ],
            ]);

        if ($response->failed()) {
            throw new RuntimeException('Gemini API error: ' . ($response->json('error.message') ?? $response->status()));
        }

        $rawText = (string) data_get($response->json(), 'candidates.0.content.parts.0.text', '');
        $decoded = json_decode($rawText, true);

        if (!is_array($decoded)) {
            throw new RuntimeException('Unable to parse structured JSON from Gemini response.');
        }

        $allowedStatuses = ['todo', 'in-progress', 'done'];
        $allowedPriorities = ['low', 'medium', 'high'];

        $dueDate = $decoded['due_date'] ?? null;
        if (is_string($dueDate) && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dueDate)) {
            $dueDate = null;
        }

        return [
            'title' => mb_substr(trim((string) ($decoded['title'] ?? $promptText)), 0, 150),
            'description' => trim((string) ($decoded['description'] ?? '')),
            'status' => in_array($decoded['status'] ?? '', $allowedStatuses, true) ? $decoded['status'] : 'todo',
            'priority' => in_array($decoded['priority'] ?? '', $allowedPriorities, true) ? $decoded['priority'] : 'medium',
            'due_date' => $dueDate,
        ];
    }
}
