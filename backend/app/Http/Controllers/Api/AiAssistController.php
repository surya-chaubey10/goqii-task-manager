<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\GeminiTaskService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use RuntimeException;

class AiAssistController extends Controller
{
    public function __construct(private readonly GeminiTaskService $geminiTaskService)
    {
    }

    /**
     * Task 7 Bonus: Convert natural-language prompt or task notes into structured task fields via Gemini.
     */
    public function assist(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'prompt' => ['required', 'string', 'min:3', 'max:500'],
            'mode' => ['sometimes', 'string', Rule::in(['parse', 'suggest'])],
        ]);

        try {
            $suggestion = $this->geminiTaskService->assistTask(
                $validated['prompt'],
                $validated['mode'] ?? 'parse'
            );

            return response()->json([
                'data' => $suggestion,
            ], 200);
        } catch (RuntimeException $e) {
            $status = str_contains($e->getMessage(), 'not configured') ? 503 : 502;

            return response()->json([
                'message' => $e->getMessage(),
            ], $status);
        }
    }
}
