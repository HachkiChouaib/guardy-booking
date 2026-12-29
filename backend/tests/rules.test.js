import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, ageInMonths, isDate } from '../src/rules.js';

test("l'âge compte seulement les mois révolus", () => {
  assert.equal(ageInMonths('2024-05-10', '2026-05-09'), 23);
  assert.equal(ageInMonths('2024-05-10', '2026-05-10'), 24);
});

test('une date impossible est refusée', () => {
  assert.equal(isDate('2026-02-30'), false);
  assert.equal(isDate('30/12/2026'), false);
  assert.equal(isDate('2026-12-30'), true);
});

test("addDays passe d'une année à l'autre", () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});
