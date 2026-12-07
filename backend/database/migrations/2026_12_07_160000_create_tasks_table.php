<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tasks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnUpdate()->cascadeOnDelete();
            $table->string('title', 150);
            $table->text('description')->nullable();
            $table->enum('status', ['todo', 'in-progress', 'done'])->default('todo');
            $table->enum('priority', ['low', 'medium', 'high'])->default('medium');
            $table->date('due_date')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'status', 'due_date'], 'idx_tasks_user_status_due');
            $table->index(['status', 'priority', 'due_date'], 'idx_tasks_status_priority_due');
            $table->index('due_date', 'idx_tasks_due_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tasks');
    }
};
