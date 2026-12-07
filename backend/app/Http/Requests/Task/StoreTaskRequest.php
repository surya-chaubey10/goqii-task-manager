<?php

namespace App\Http\Requests\Task;

use App\Models\Task;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        $rules = [
            'title' => ['required', 'string', 'min:2', 'max:150'],
            'description' => ['nullable', 'string', 'max:5000'],
            'status' => ['sometimes', 'string', Rule::in(Task::STATUSES)],
            'priority' => ['sometimes', 'string', Rule::in(Task::PRIORITIES)],
            'due_date' => ['nullable', 'date_format:Y-m-d'],
        ];

        // Admins can optionally assign a task to any existing user
        if ($this->user()?->isAdmin()) {
            $rules['user_id'] = ['sometimes', 'integer', 'exists:users,id'];
        }

        return $rules;
    }
}
