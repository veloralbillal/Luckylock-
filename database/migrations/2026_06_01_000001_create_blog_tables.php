<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('blog_posts')) {
            Schema::create('blog_posts', function (Blueprint $table) {
                $table->string('id', 64)->primary();
                $table->string('title', 220);
                $table->string('highlight_phrase', 120)->nullable();
                $table->string('slug', 220)->unique();
                $table->string('category', 100)->default('Platform Updates')->index();
                $table->text('excerpt');
                $table->enum('content_mode', ['rich', 'html', 'markdown'])->default('rich');
                $table->longText('content');
                $table->json('highlights_json')->nullable();
                $table->string('callout_title', 160)->nullable();
                $table->text('callout_body')->nullable();
                $table->string('author', 100)->default('System Administrator');
                $table->string('display_date', 40)->nullable();
                $table->string('read_time', 40)->nullable();
                $table->unsignedInteger('views')->default(0);
                $table->unsignedInteger('likes')->default(0);
                $table->json('liked_by_user_ids_json')->nullable();
                $table->longText('image_url')->nullable();
                $table->enum('status', ['published', 'draft'])->default('published')->index();
                $table->dateTime('created_at')->useCurrent()->index();
                $table->dateTime('updated_at')->useCurrent()->useCurrentOnUpdate();
            });
        }

        if (!Schema::hasTable('blog_comments')) {
            Schema::create('blog_comments', function (Blueprint $table) {
                $table->string('id', 64)->primary();
                $table->string('post_id', 64)->index();
                $table->string('parent_id', 64)->nullable()->index();
                $table->string('user_id', 64)->index();
                $table->string('username', 64);
                $table->string('full_name', 120);
                $table->string('avatar_url', 2000)->nullable();
                $table->enum('role', ['user', 'agent', 'sub_agent', 'moderator', 'admin'])->default('user');
                $table->text('content');
                $table->json('liked_by_user_ids_json')->nullable();
                $table->dateTime('created_at')->useCurrent();
                $table->dateTime('updated_at')->useCurrent()->useCurrentOnUpdate();

                $table->foreign('post_id')
                    ->references('id')
                    ->on('blog_posts')
                    ->onDelete('cascade');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('blog_comments');
        Schema::dropIfExists('blog_posts');
    }
};
