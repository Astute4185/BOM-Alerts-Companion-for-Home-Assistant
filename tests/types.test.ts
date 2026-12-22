import type { Warning, WarningImage, WarningSensor } from "../src/types.js";
import fixture0 from "./fixtures/enrichment-unavailable.json" with { type: "json" };
import fixture1 from "./fixtures/first-image-failed.json" with { type: "json" };
import fixture2 from "./fixtures/flood-warning.json" with { type: "json" };
import fixture3 from "./fixtures/heatwave-warning.json" with { type: "json" };
import fixture4 from "./fixtures/image-gap.json" with { type: "json" };
import fixture5 from "./fixtures/malformed.json" with { type: "json" };
import fixture6 from "./fixtures/multiple-warnings.json" with { type: "json" };
import fixture7 from "./fixtures/no-image.json" with { type: "json" };
import fixture8 from "./fixtures/no-warnings.json" with { type: "json" };
import fixture9 from "./fixtures/resolved-warning.json" with { type: "json" };
import fixture10 from "./fixtures/revised-warning.json" with { type: "json" };
import fixture11 from "./fixtures/single-image.json" with { type: "json" };
import fixture12 from "./fixtures/single-warning.json" with { type: "json" };
import fixture13 from "./fixtures/unavailable.json" with { type: "json" };
import fixture14 from "./fixtures/unknown.json" with { type: "json" };
import fixture15 from "./fixtures/integration-current-schema.json" with { type: "json" };

// Verify the actual JSON fixture shape against the TypeScript contract.
const fixtures = [
  fixture0,
  fixture1,
  fixture2,
  fixture3,
  fixture4,
  fixture5,
  fixture6,
  fixture7,
  fixture8,
  fixture9,
  fixture10,
  fixture11,
  fixture12,
  fixture13,
  fixture14,
  fixture15,
] satisfies readonly WarningSensor[];
void fixtures;

// Reject legacy image aliases at the typed consumer boundary.
type HasLegacyImageField = Extract<keyof Warning, "image_url" | "image_urls">;
const noLegacyFields: HasLegacyImageField extends never ? true : false = true;
void noLegacyFields;

const invalidImage: WarningImage = {
  // @ts-expect-error image sequence is numeric, not text
  sequence: "1",
  url: "/media/local/example.png",
  content_type: "image/png",
};
void invalidImage;
