/** Consumer contract for the BOM warnings sensor, not a raw BOM API response.
 * Enrichment is provisional until the relevant upstream releases are agreed.
 */
export interface ReferenceLink {
  title: string;
  url: string;
}

export interface RiverHeight {
  location: string;
  height: number;
  unit: string;
  tendency?: string;
  observation_time?: string;
}

/** Source position is one-based; gaps are legitimate. */
export interface WarningImage {
  sequence: number;
  /** BOM product URL in current integrations; a local HA path in legacy snapshots. */
  url: string;
  content_type: string;
  /** Authenticated Home Assistant media path when the integration has cached this image. */
  local_url?: string;
  cache_status?: "cached" | "unavailable";
  title?: string;
  alt_text?: string;
  caption?: string;
}

export interface Warning {
  id: string;
  type: string;
  title: string;
  short_title: string;
  state: string;
  warning_group_type: string;
  issue_time: string;
  expiry_time: string;
  phase: string;
  icon?: string;
  issue_type?: string;
  sub_title?: string;
  area_summary?: string | readonly string[];
  severity_code?: readonly string[];

  // PR 2: optional text; status values are not a final upstream enum.
  enrichment_status?: string;
  summary?: string;
  weather_situation?: string;

  // PR 3: optional structured detail.
  details?: string;
  safety_advice?: string;
  next_issue?: string;
  warning_number?: number;
  validity_period?: string;
  warning_url?: string;
  reference_links?: readonly (ReferenceLink | string)[];

  // PR 4 and PR 5: optional specialised content.
  river_heights?: readonly RiverHeight[];
  images?: readonly WarningImage[];
}

export interface WarningSensorAttributes {
  warnings?: readonly Warning[];
  response_timestamp?: string;
  copyright?: string;
  attribution?: string;
  friendly_name?: string;
}

/** HA exposes sensor states as strings, including unknown/unavailable. */
export interface WarningSensor {
  entity_id: string;
  state: string;
  attributes: WarningSensorAttributes;
}
