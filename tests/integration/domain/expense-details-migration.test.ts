import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { expect, it } from "vitest";

it("preserves descriptions and notes, including deleted expenses, before dropping description", async () => {
  const pool = new Pool({
    connectionString: process.env.TEST_DATABASE_URL,
    max: 1,
  });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`CREATE TEMP TABLE expenses (
      id text PRIMARY KEY, description text NOT NULL, notes text,
      category text NOT NULL, amount integer NOT NULL, version integer NOT NULL,
      deleted_at timestamptz
    ) ON COMMIT DROP`);
    const fixtures = [
      { description: "Lunch", notes: null, expected: "Lunch" },
      { description: "Taxi", notes: "", expected: "Taxi" },
      {
        description: "Dinner",
        notes: "Includes parking",
        expected: "Dinner\n\nIncludes parking",
      },
      {
        description: "  Keep spacing  ",
        notes: "line 1\nline 2",
        expected: "  Keep spacing  \n\nline 1\nline 2",
      },
      {
        description: "x".repeat(255),
        notes: "y".repeat(2000),
        expected: "x".repeat(255) + "\n\n" + "y".repeat(2000),
      },
      { description: "", notes: "Existing note", expected: "Existing note" },
    ];
    for (const [index, fixture] of fixtures.entries()) {
      await client.query(
        "INSERT INTO pg_temp.expenses VALUES ($1, $2, $3, 'Food', 10001, 7, $4)",
        [
          String(index),
          fixture.description,
          fixture.notes,
          index % 2 ? "2026-11-01T00:00:00Z" : null,
        ],
      );
    }
    await client.query(
      readFileSync("drizzle/0007_expense_description_to_notes.sql", "utf8"),
    );
    await client.query(
      readFileSync("drizzle/0008_retire_expense_description.sql", "utf8"),
    );
    const { rows } = await client.query(
      "SELECT * FROM pg_temp.expenses ORDER BY id",
    );
    expect(rows).toHaveLength(fixtures.length);
    for (const [index, row] of rows.entries()) {
      expect(row).toMatchObject({
        notes: fixtures[index]!.expected,
        category: "Food",
        amount: 10001,
        version: 8,
      });
      expect(row).not.toHaveProperty("description");
      expect(row.deleted_at !== null).toBe(index % 2 === 1);
    }
  } finally {
    await client.query("ROLLBACK");
    client.release();
    await pool.end();
  }
});
