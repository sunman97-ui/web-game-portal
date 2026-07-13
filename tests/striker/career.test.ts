import { describe, expect, it } from 'vitest';

import {
  RATING_LOSS,
  RATING_MAX,
  RATING_MIN,
  RATING_START,
  RATING_WIN_BASE,
} from '../../src/games/striker/logic/constants';
import {
  createCareerState,
  deserializeCareer,
  getCurrentDifficulty,
  serializeCareer,
  tickCareer,
} from '../../src/games/striker/logic/career';

describe('career progression', () => {
  it('creates fresh career at RATING_START', () => {
    const career = createCareerState();
    expect(career.rating).toBe(RATING_START);
    expect(career.matchesPlayed).toBe(0);
    expect(career.wins).toBe(0);
    expect(career.goalsScored).toBe(0);
    expect(career.streak).toBe(0);
  });

  it('tickCareer applies win bonus to rating', () => {
    let career = createCareerState();
    const initialRating = career.rating;
    const difficulty = Math.floor(initialRating / 10);
    const expectedBonus = RATING_WIN_BASE + Math.floor(difficulty / 2);

    career = tickCareer(career, 1, true);

    expect(career.rating).toBeGreaterThan(initialRating);
    expect(career.rating).toBe(initialRating + expectedBonus);
    expect(career.matchesPlayed).toBe(1);
    expect(career.wins).toBe(1);
    expect(career.goalsScored).toBe(1);
  });

  it('tickCareer applies loss penalty to rating', () => {
    let career = createCareerState();
    const initialRating = career.rating;

    career = tickCareer(career, 0, false);

    expect(career.rating).toBeLessThan(initialRating);
    expect(career.rating).toBe(initialRating + RATING_LOSS);
    expect(career.matchesPlayed).toBe(1);
    expect(career.wins).toBe(0);
  });

  it('tickCareer tracks matches played and wins separately', () => {
    let career = createCareerState();

    career = tickCareer(career, 1, true);
    career = tickCareer(career, 0, false);
    career = tickCareer(career, 1, true);

    expect(career.matchesPlayed).toBe(3);
    expect(career.wins).toBe(2);
  });

  it('tickCareer accumulates goals scored', () => {
    let career = createCareerState();

    career = tickCareer(career, 3, true); // 3 goals in a win
    expect(career.goalsScored).toBe(3);

    career = tickCareer(career, 2, false); // 2 goals in a loss
    expect(career.goalsScored).toBe(5);
  });

  it('rating is clamped to [RATING_MIN, RATING_MAX]', () => {
    let career = createCareerState();

    // Reduce rating to minimum
    for (let i = 0; i < 100; i++) {
      career = tickCareer(career, 0, false);
    }
    expect(career.rating).toBe(RATING_MIN);

    // Increase rating to maximum
    for (let i = 0; i < 100; i++) {
      career = tickCareer(career, 1, true);
    }
    expect(career.rating).toBe(RATING_MAX);
  });

  it('win bonus scales with difficulty', () => {
    let career1 = createCareerState();
    const initialRating1 = career1.rating;
    const difficulty1 = Math.floor(initialRating1 / 10);

    career1 = tickCareer(career1, 1, true);
    const rating1After = career1.rating;
    const bonus1 = rating1After - initialRating1;

    // Move to a higher difficulty rating
    let career2 = createCareerState();
    career2.rating = 80;
    const initialRating2 = career2.rating;
    const difficulty2 = Math.floor(initialRating2 / 10);

    career2 = tickCareer(career2, 1, true);
    const rating2After = career2.rating;
    const bonus2 = rating2After - initialRating2;

    // Higher difficulty should give larger bonus
    expect(difficulty2).toBeGreaterThan(difficulty1);
    expect(bonus2).toBeGreaterThan(bonus1);
  });

  it('tracks winning streak (positive) and losing streak (negative)', () => {
    let career = createCareerState();

    career = tickCareer(career, 1, true);
    expect(career.streak).toBe(1);

    career = tickCareer(career, 1, true);
    expect(career.streak).toBe(2);

    career = tickCareer(career, 0, false);
    expect(career.streak).toBe(-1);

    career = tickCareer(career, 0, false);
    expect(career.streak).toBe(-2);

    career = tickCareer(career, 1, true);
    expect(career.streak).toBe(1);
  });

  it('getCurrentDifficulty returns 0-9 based on rating', () => {
    const career = createCareerState();

    career.rating = 0;
    expect(getCurrentDifficulty(career)).toBe(0);

    career.rating = 25;
    expect(getCurrentDifficulty(career)).toBe(2);

    career.rating = 50;
    expect(getCurrentDifficulty(career)).toBe(5);

    career.rating = 99;
    expect(getCurrentDifficulty(career)).toBe(9);
  });

  it('serializeCareer returns plain object', () => {
    let career = createCareerState();
    career = tickCareer(career, 2, true);
    career = tickCareer(career, 1, false);

    const serialized = serializeCareer(career);

    expect(serialized).toEqual({
      rating: career.rating,
      matchesPlayed: career.matchesPlayed,
      wins: career.wins,
      goalsScored: career.goalsScored,
      streak: career.streak,
    });
  });

  it('deserializeCareer reconstructs career from object', () => {
    const data = {
      rating: 75,
      matchesPlayed: 10,
      wins: 7,
      goalsScored: 15,
      streak: 2,
    };

    const career = deserializeCareer(data);

    expect(career.rating).toBe(75);
    expect(career.matchesPlayed).toBe(10);
    expect(career.wins).toBe(7);
    expect(career.goalsScored).toBe(15);
    expect(career.streak).toBe(2);
  });

  it('deserializeCareer returns fresh career on undefined', () => {
    const career = deserializeCareer(undefined);

    expect(career.rating).toBe(RATING_START);
    expect(career.matchesPlayed).toBe(0);
    expect(career.wins).toBe(0);
    expect(career.goalsScored).toBe(0);
    expect(career.streak).toBe(0);
  });

  it('deserializeCareer returns fresh career on null', () => {
    const career = deserializeCareer(null);

    expect(career.rating).toBe(RATING_START);
    expect(career.matchesPlayed).toBe(0);
  });

  it('deserializeCareer validates rating bounds', () => {
    let data = { rating: -10, matchesPlayed: 0, wins: 0, goalsScored: 0, streak: 0 };
    let career = deserializeCareer(data);
    expect(career.rating).toBe(RATING_START); // invalid, default to start

    data = { rating: 150, matchesPlayed: 0, wins: 0, goalsScored: 0, streak: 0 };
    career = deserializeCareer(data);
    expect(career.rating).toBe(RATING_START); // invalid, default to start

    data = { rating: 50, matchesPlayed: 0, wins: 0, goalsScored: 0, streak: 0 };
    career = deserializeCareer(data);
    expect(career.rating).toBe(50); // valid
  });

  it('deserializeCareer handles corrupted data gracefully', () => {
    const career1 = deserializeCareer({ rating: 'invalid' });
    expect(career1.rating).toBe(RATING_START);

    const career2 = deserializeCareer({ matchesPlayed: -5 });
    expect(career2.matchesPlayed).toBe(0);

    const career3 = deserializeCareer({ wins: 100, matchesPlayed: 10 });
    expect(career3.wins).toBeLessThanOrEqual(10); // clamped to matchesPlayed
  });

  it('round-trip serialization preserves state', () => {
    let career1 = createCareerState();
    career1 = tickCareer(career1, 3, true);
    career1 = tickCareer(career1, 2, false);

    const serialized = serializeCareer(career1);
    const career2 = deserializeCareer(serialized);

    expect(career2.rating).toBe(career1.rating);
    expect(career2.matchesPlayed).toBe(career1.matchesPlayed);
    expect(career2.wins).toBe(career1.wins);
    expect(career2.goalsScored).toBe(career1.goalsScored);
    expect(career2.streak).toBe(career1.streak);
  });

  it('deserializeCareer rejects NaN and Infinity in counters, falling back to safe defaults', () => {
    const nanData = {
      rating: 50,
      matchesPlayed: NaN,
      wins: NaN,
      goalsScored: NaN,
      streak: NaN,
    };
    const careerFromNaN = deserializeCareer(nanData);
    expect(careerFromNaN.matchesPlayed).toBe(0);
    expect(careerFromNaN.wins).toBe(0);
    expect(careerFromNaN.goalsScored).toBe(0);
    expect(careerFromNaN.streak).toBe(0);

    const infinityData = {
      rating: 50,
      matchesPlayed: Infinity,
      wins: Infinity,
      goalsScored: Infinity,
      streak: -Infinity,
    };
    const careerFromInfinity = deserializeCareer(infinityData);
    expect(careerFromInfinity.matchesPlayed).toBe(0);
    expect(careerFromInfinity.wins).toBe(0);
    expect(careerFromInfinity.goalsScored).toBe(0);
    expect(careerFromInfinity.streak).toBe(0);

    // Serializing the sanitized result must never re-persist the invalid values.
    const reserialized = serializeCareer(careerFromNaN);
    expect(Number.isFinite(reserialized.matchesPlayed as number)).toBe(true);
    expect(Number.isFinite(reserialized.wins as number)).toBe(true);
    expect(Number.isFinite(reserialized.goalsScored as number)).toBe(true);
    expect(Number.isFinite(reserialized.streak as number)).toBe(true);
  });
});
