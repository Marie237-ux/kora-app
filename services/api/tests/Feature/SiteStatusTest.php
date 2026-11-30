<?php

namespace Tests\Feature;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class SiteStatusTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-11-30 10:00:00', 'Africa/Douala'));
    }

    private function staff(User $user): void
    {
        $this->withSession(['password_hash_web' => $user->getAuthPassword()]);
        $this->app['session']->save();
        $this->app['auth']->forgetGuards();
        $this->actingAs($user, 'web')
            ->withSession(['mfa_verified' => true, 'auth.password_confirmed_at' => now()->timestamp])
            ->withHeaders(['Origin' => 'http://localhost:3000', 'Accept' => 'application/json']);
    }

    private function save(array $data)
    {
        return $this->withHeader('Idempotency-Key', (string) Str::uuid())->putJson('/api/v1/operations/site/maintenance', $data);
    }

    public function test_the_site_is_open_by_default(): void
    {
        $this->getJson('/api/v1/site/status')
            ->assertOk()
            ->assertExactJson(['data' => ['maintenance' => false, 'message' => null, 'until' => null, 'bypass' => false]]);
    }

    public function test_the_owner_closes_and_reopens_the_site_with_a_message_in_both_languages(): void
    {
        $owner = User::factory()->create(['roles' => ['owner'], 'name' => 'Marie', 'two_factor_confirmed_at' => now()]);
        $this->staff($owner);
        $this->save([
            'version' => 1,
            'maintenance' => true,
            'message' => ['fr' => ' On range les rayons. ', 'en' => 'Tidying the aisles.'],
            'until' => '2026-11-30T14:00:00+01:00',
        ])->assertOk()->assertJsonPath('data.maintenance', true)->assertJsonPath('data.version', 2)
            ->assertJsonPath('data.message.fr', 'On range les rayons.')->assertJsonPath('data.updated_by', 'Marie');
        $this->assertDatabaseHas('command_receipts', ['actor_id' => $owner->id, 'command' => 'site.maintenance']);

        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->withHeader('X-Kora-Locale', 'en')->getJson('/api/v1/site/status')
            ->assertOk()
            ->assertJsonPath('data.maintenance', true)
            ->assertJsonPath('data.message', 'Tidying the aisles.')
            ->assertJsonPath('data.until', '2026-11-30T14:00:00+01:00')
            ->assertJsonPath('data.bypass', false);

        $this->staff($owner);
        $this->save(['version' => 2, 'maintenance' => false, 'message' => ['fr' => null, 'en' => null], 'until' => null])
            ->assertOk()->assertJsonPath('data.maintenance', false)->assertJsonPath('data.message.fr', '');
    }

    public function test_team_members_see_the_site_during_maintenance(): void
    {
        DB::table('site_status')->where('id', 1)->update(['maintenance' => true]);
        $this->actingAs(User::factory()->create(['roles' => ['support']]), 'web');
        $this->getJson('/api/v1/site/status')->assertJsonPath('data.bypass', true);

        $this->app['auth']->forgetGuards();
        $this->actingAs(User::factory()->create(['roles' => ['client']]), 'web');
        $this->getJson('/api/v1/site/status')->assertJsonPath('data.bypass', false);
    }

    public function test_only_the_owner_can_switch_and_a_stale_version_is_refused(): void
    {
        $this->staff(User::factory()->create(['roles' => ['catalogue'], 'two_factor_confirmed_at' => now()]));
        $this->getJson('/api/v1/operations/site/maintenance')->assertForbidden();
        $this->save(['version' => 1, 'maintenance' => true, 'message' => ['fr' => null, 'en' => null]])->assertForbidden();

        $this->app['auth']->forgetGuards();
        $this->staff(User::factory()->create(['roles' => ['owner'], 'two_factor_confirmed_at' => now()]));
        $this->getJson('/api/v1/operations/site/maintenance')->assertOk()->assertJsonPath('data.version', 1);
        $this->save(['version' => 3, 'maintenance' => true, 'message' => ['fr' => null, 'en' => null]])->assertConflict();
        $this->save(['version' => 1, 'maintenance' => true, 'message' => ['fr' => null, 'en' => null], 'until' => '2026-11-29T10:00:00+01:00'])
            ->assertUnprocessable();
        $this->assertDatabaseHas('site_status', ['id' => 1, 'maintenance' => false]);
    }
}
