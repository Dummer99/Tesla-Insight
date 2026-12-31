export interface AddressParts {
  name: string | null;
  road: string | null;
  county: string | null;
  city: string | null;
  display: string | null;
}

/** 地址短标签：优先 POI 名 → 道路 → 区县 → 城市 → display_name 首段 */
export function pickAddressLabel(parts: AddressParts): string | null {
  for (const candidate of [parts.name, parts.road, parts.county, parts.city]) {
    if (candidate && candidate.trim().length > 0) return candidate.trim();
  }
  if (parts.display && parts.display.trim().length > 0) {
    return parts.display.split(',')[0]?.trim() ?? null;
  }
  return null;
}

/** 地址完整显示（detail 场景优先 display_name，其次逐级拼接） */
export function pickAddressFull(parts: AddressParts): string | null {
  const segments = [parts.city, parts.county, parts.road, parts.name]
    .map((item) => item?.trim())
    .filter((item): item is string => Boolean(item));
  if (segments.length > 0) return [...new Set(segments)].join(' · ');
  return pickAddressLabel(parts);
}
