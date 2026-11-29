import { auth } from "@/auth";
import {
  getVisitedCountriesForUser,
  upsertVisitedCountry,
  deleteVisitedCountriesForUser,
  deleteVisitedCountry,
} from "@/lib/db";
import { getMobileSession } from "@/lib/mobile-auth";
import countriesManifest from "@/data/countries.json";

const VALID_SOURCES = new Set(["photo", "manual"]);
const ENABLED_COUNTRY_IDS = new Set(
  countriesManifest.countries.filter((country) => country.enabled).map((country) => country.iso3)
);
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request) {
  const session = (await auth()) || (await getMobileSession(request));
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const visited = await getVisitedCountriesForUser(session.user.id);
    return Response.json({ visited });
  } catch (error) {
    console.error("Visited countries fetch error:", error);
    if (error?.code === "42P01") {
      return Response.json({ visited: [] });
    }
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
}

export async function POST(request) {
  const session = (await auth()) || (await getMobileSession(request));
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { countryId, source, firstSeen, evidenceCount, confirmed } = body;

    if (
      !countryId ||
      !ENABLED_COUNTRY_IDS.has(countryId) ||
      !VALID_SOURCES.has(source)
    ) {
      return Response.json({ error: "Invalid visited-country data." }, { status: 400 });
    }

    if (
      firstSeen != null &&
      (typeof firstSeen !== "string" || !DATE_ONLY.test(firstSeen))
    ) {
      return Response.json({ error: "Invalid firstSeen date." }, { status: 400 });
    }

    const resolvedEvidenceCount =
      typeof evidenceCount === "number" && Number.isFinite(evidenceCount) && evidenceCount > 0
        ? Math.min(Math.floor(evidenceCount), 1000)
        : 1;

    const stat = await upsertVisitedCountry({
      userId: session.user.id,
      countryId,
      source,
      firstSeen: firstSeen ?? null,
      evidenceCount: resolvedEvidenceCount,
      confirmed: Boolean(confirmed),
    });

    return Response.json({ visited: stat });
  } catch (error) {
    console.error("Visited country save error:", error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
}

export async function DELETE(request) {
  const session = (await auth()) || (await getMobileSession(request));
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const countryId = searchParams.get("countryId");

    if (countryId) {
      if (!ENABLED_COUNTRY_IDS.has(countryId)) {
        return Response.json({ error: "Invalid countryId." }, { status: 400 });
      }
      await deleteVisitedCountry(session.user.id, countryId);
      return Response.json({ cleared: true, countryId });
    }

    await deleteVisitedCountriesForUser(session.user.id);
    return Response.json({ cleared: true });
  } catch (error) {
    console.error("Visited countries clear error:", error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
}
