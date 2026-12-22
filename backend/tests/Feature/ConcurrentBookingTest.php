<?php

namespace Tests\Feature;

use App\Models\Booking;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;
use Tests\TestCase;

/** Several real PHP processes try to book the same nights at the same moment. */
class ConcurrentBookingTest extends TestCase
{
    private const GUESTS = 8;

    private string $directory;

    /** @var array<string, string> */
    private array $environment = [];

    protected function setUp(): void
    {
        parent::setUp();

        $this->directory = sys_get_temp_dir().DIRECTORY_SEPARATOR.'villa-'.Str::random(10);
        mkdir($this->directory);

        // SQLite needs a file here: an in-memory database is private to one process.
        $database = $this->directory.DIRECTORY_SEPARATOR.'race.sqlite';
        touch($database);
        config(['database.connections.sqlite.database' => $database]);
        DB::purge('sqlite');
        $this->environment = ['DB_CONNECTION' => 'sqlite', 'DB_DATABASE' => $database, 'APP_ENV' => 'testing'];

        $this->artisan('migrate:fresh')->assertSuccessful();
        $this->villa();
    }

    protected function tearDown(): void
    {
        DB::purge('sqlite');
        array_map('unlink', glob($this->directory.DIRECTORY_SEPARATOR.'*') ?: []);
        @rmdir($this->directory);

        parent::tearDown();
    }

    public function test_the_naive_version_double_books(): void
    {
        $this->race('legacy');

        $this->assertGreaterThan(1, Booking::query()->count(), 'The old code should reproduce the bug.');
    }

    public function test_exactly_one_guest_gets_the_nights(): void
    {
        $results = $this->race('fixed');

        $this->assertSame(['booked' => 1, 'refused' => self::GUESTS - 1], $results);
        $this->assertSame(1, Booking::query()->count());
        $this->assertDatabaseCount('occupied_nights', 2);
    }

    /** @return array<string, int> */
    private function race(string $mode): array
    {
        $go = $this->directory.DIRECTORY_SEPARATOR.'go';
        $workers = [];

        for ($i = 0; $i < self::GUESTS; $i++) {
            $ready = $this->directory.DIRECTORY_SEPARATOR."ready-{$i}";
            $workers[$ready] = new Process([PHP_BINARY, base_path('tests/Concurrency/worker.php'), $mode, $go, $ready], base_path(), $this->environment);
            $workers[$ready]->start();
        }

        for ($deadline = microtime(true) + 30; count(array_filter(array_keys($workers), 'file_exists')) < self::GUESTS; usleep(5000)) {
            $this->assertLessThan($deadline, microtime(true), 'Workers did not start in time.');
        }

        touch($go);
        $results = [];

        foreach ($workers as $worker) {
            $worker->wait();
            $this->assertTrue($worker->isSuccessful() || $worker->getOutput() !== '', $worker->getErrorOutput());
            $results[] = trim($worker->getOutput());
        }

        $counts = array_count_values($results);
        ksort($counts);

        return $counts;
    }
}
