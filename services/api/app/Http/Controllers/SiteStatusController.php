<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Storefront maintenance switch. The site asks the public status before each page; during maintenance it shows its
 * maintenance page, except to signed-in team members (bypass) so they can check the site before reopening it.
 */
final class SiteStatusController extends OperationalController
{
    public function show(Request $http)
    {
        $row = $this->row();
        $locale = app()->getLocale() === 'en' ? 'en' : 'fr';
        $message = json_decode($row->message ?? 'null', true) ?? [];

        return response()
            ->json(['data' => [
                'maintenance' => (bool) $row->maintenance,
                'message' => $row->maintenance ? ($message[$locale] ?? $message['fr'] ?? null) ?: null : null,
                'until' => $row->maintenance && $row->until ? $this->iso($row->until) : null,
                'bypass' => (bool) $row->maintenance && (bool) auth('sanctum')->user()?->isStaff(),
            ]])
            ->header('Cache-Control', 'no-store');
    }

    public function manage()
    {
        return ['data' => $this->present($this->row())];
    }

    public function update(Request $http)
    {
        $d = $http->validate([
            'version' => ['required', 'integer', 'min:1'],
            'maintenance' => ['required', 'boolean'],
            'message' => ['present', 'array:fr,en'],
            'message.fr' => ['nullable', 'string', 'max:280'],
            'message.en' => ['nullable', 'string', 'max:280'],
            'until' => ['nullable', 'date', 'after:now'],
        ]);

        return $this->command($http, 'site.maintenance', $d, function (array $d) use ($http) {
            $row = DB::table('site_status')->where('id', 1)->lockForUpdate()->first();
            abort_unless((int) $row->version === $d['version'], 409);
            $message = array_filter(array_map(fn ($v) => is_string($v) ? trim($v) : null, $d['message']));
            DB::table('site_status')->where('id', 1)->update([
                'maintenance' => $d['maintenance'],
                'message' => $message ? json_encode($message, JSON_UNESCAPED_UNICODE) : null,
                'until' => $d['until'] ?? null,
                'updated_by' => $http->user()->id,
                'version' => $row->version + 1,
                'updated_at' => now(),
            ]);

            return $this->present($this->row());
        });
    }

    private function row(): object
    {
        return DB::table('site_status')->where('id', 1)->first()
            ?? (object) ['maintenance' => false, 'message' => null, 'until' => null, 'updated_by' => null, 'version' => 1, 'updated_at' => null];
    }

    private function present(object $row): array
    {
        $message = json_decode($row->message ?? 'null', true) ?? [];

        return [
            'maintenance' => (bool) $row->maintenance,
            'message' => ['fr' => $message['fr'] ?? '', 'en' => $message['en'] ?? ''],
            'until' => $row->until ? $this->iso($row->until) : null,
            'version' => (int) $row->version,
            'updated_by' => $row->updated_by ? DB::table('users')->where('id', $row->updated_by)->value('name') : null,
            'updated_at' => $row->updated_at ? $this->iso($row->updated_at) : null,
        ];
    }

    private function iso(string $value): string
    {
        return Carbon::parse($value)->toIso8601String();
    }
}
