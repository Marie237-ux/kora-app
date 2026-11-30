<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // One row: whether the storefront shows its maintenance page, the line shown to visitors (fr/en) and the
        // planned return. Switched from the back office, effective at once (not a versioned CMS document); every
        // switch is kept in command_receipts with its author.
        Schema::create('site_status', function (Blueprint $t) {
            $t->unsignedTinyInteger('id')->primary();
            $t->boolean('maintenance')->default(false);
            $t->json('message')->nullable();
            $t->timestamp('until')->nullable();
            $t->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $t->unsignedInteger('version')->default(1);
            $t->timestamps();
        });
        DB::table('site_status')->insert(['id' => 1, 'maintenance' => false, 'created_at' => now(), 'updated_at' => now()]);
    }

    public function down(): void
    {
        Schema::dropIfExists('site_status');
    }
};
