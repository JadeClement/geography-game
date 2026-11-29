/**
 * Country facts must not name the answer while a question is asking which country.
 *
 * Run: node --import ./scripts/register-alias.mjs --test scripts/test-country-facts.js
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { concealCountryName } from "@/lib/countryFacts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const countries = JSON.parse(
  readFileSync(resolve(ROOT, "data/countries.json"), "utf8"),
).countries;
const highlights = JSON.parse(
  readFileSync(resolve(ROOT, "data/country-highlights.json"), "utf8"),
).highlights;

const ARGENTINA =
  "Argentina has both the highest and the lowest points in the Southern Hemisphere—Mount Aconcagua and Laguna del Carbon.";

test("hides Argentina when the question is which country has this capital", () => {
  assert.equal(
    concealCountryName(ARGENTINA, "Argentina"),
    "This country has both the highest and the lowest points in the Southern Hemisphere—Mount Aconcagua and Laguna del Carbon.",
  );
});

test("keeps a fact intact when called with no country", () => {
  assert.equal(concealCountryName(ARGENTINA, ""), ARGENTINA);
});

test("rewrites possessives, articles, short names, and demonyms", () => {
  assert.equal(
    concealCountryName(
      "Long stretches of Germany's autobahn network have no general speed limit at all.",
      "Germany",
    ),
    "Long stretches of this country's autobahn network have no general speed limit at all.",
  );
  assert.equal(
    concealCountryName(
      "The United Arab Emirates is home to the Burj Khalifa, the world's tallest building at over 828 meters.",
      "United Arab Emirates",
    ),
    "This country is home to the Burj Khalifa, the world's tallest building at over 828 meters.",
  );
  assert.equal(
    concealCountryName(
      "No place in the United Kingdom is more than about 125 kilometers from the sea.",
      "United Kingdom",
    ),
    "No place in this country is more than about 125 kilometers from the sea.",
  );
  assert.equal(
    concealCountryName("Serbia is one of the world's largest exporters of raspberries.", "Republic of Serbia"),
    "This country is one of the world's largest exporters of raspberries.",
  );
  assert.equal(
    concealCountryName(
      'The name Burkina Faso means "land of upright people," chosen in 1984 to replace Upper Volta.',
      "Burkina Faso",
    ),
    'This country\'s name means "land of upright people," chosen in 1984 to replace Upper Volta.',
  );
  assert.equal(
    concealCountryName(
      'The necktie takes its name from Croatian soldiers, whose "cravat" style spread across Europe in the 1600s.',
      "Croatia",
    ),
    'The necktie takes its name from this country\'s soldiers, whose "cravat" style spread across Europe in the 1600s.',
  );
});

test("does not blank a different country mentioned in the same fact", () => {
  const sudan =
    "Sudan has more ancient pyramids than Egypt—around 200 of them, built by the kingdom of Kush.";
  assert.equal(
    concealCountryName(sudan, "Sudan"),
    "This country has more ancient pyramids than Egypt—around 200 of them, built by the kingdom of Kush.",
  );
  assert.match(concealCountryName(sudan, "Egypt"), /Sudan has more ancient pyramids than this country/);
});

test("hides city titles and a second country that would give the answer away", () => {
  assert.equal(
    concealCountryName(
      "Vatican City is the world's smallest independent state by both area and population.",
      "Vatican",
    ),
    "This country is the world's smallest independent state by both area and population.",
  );
  assert.equal(
    concealCountryName(
      "Zimbabwe is named after Great Zimbabwe, a vast stone city built without any mortar.",
      "Zimbabwe",
    ),
    "This country is named after this country, a vast stone city built without any mortar.",
  );
  assert.equal(
    concealCountryName(
      "The Demilitarized Zone between North Korea and South Korea has become an accidental wildlife refuge.",
      "North Korea",
    ),
    "The Demilitarized Zone between this country and another country has become an accidental wildlife refuge.",
  );
  assert.equal(
    concealCountryName(
      "The Great Pyramid of Giza is the oldest of the Seven Wonders of the Ancient World and the only one still standing.",
      "Egypt",
    ),
    "The Great Pyramid of Giza is the oldest of the Seven Wonders of the Ancient World and the only one still standing.",
  );
});

test("does not treat a shorter country name as part of a longer one", () => {
  assert.equal(
    concealCountryName("Nigeria's film industry, Nollywood, releases more movies each year than Hollywood does.", "Niger"),
    "Nigeria's film industry, Nollywood, releases more movies each year than Hollywood does.",
  );
  assert.equal(
    concealCountryName("South Sudan became the world's newest country in 2011.", "Sudan"),
    "South Sudan became the world's newest country in 2011.",
  );
  assert.equal(
    concealCountryName("Papua New Guinea speaks more than 800 languages.", "Guinea"),
    "Papua New Guinea speaks more than 800 languages.",
  );
  assert.equal(
    concealCountryName("Guinea-Bissau's Bijagos Archipelago has 88 islands.", "Guinea"),
    "Guinea-Bissau's Bijagos Archipelago has 88 islands.",
  );
});

test("every highlight drops its own country name", () => {
  const byIso = new Map(countries.map((country) => [country.iso3, country]));
  const leaks = [];

  for (const [iso, text] of Object.entries(highlights)) {
    const country = byIso.get(iso);
    if (!country) continue;
    const concealed = concealCountryName(text, country.name);
    const folded = concealed.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    const name = country.name.replace(/^the\s+/i, "");
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}])${name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`,
      "u",
    );
    if (pattern.test(folded)) leaks.push(`${iso}: ${concealed}`);
  }

  assert.deepEqual(leaks, []);
});
