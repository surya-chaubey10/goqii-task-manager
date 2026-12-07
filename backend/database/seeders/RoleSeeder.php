<?php

namespace Database\Seeders;

use App\Models\Role;
use Illuminate\Database\Seeder;

class RoleSeeder extends Seeder
{
    public function run(): void
    {
        Role::firstOrCreate(
            ['name' => Role::ADMIN],
            ['description' => 'Administrator with full access across all users and tasks']
        );

        Role::firstOrCreate(
            ['name' => Role::USER],
            ['description' => 'Standard user who can manage only their own tasks']
        );
    }
}
