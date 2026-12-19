import { pickSigns, signSrc } from "@/lib/risk-icons";
import type { AdviceSeverity } from "@/lib/types";

export function HazardIcon({
  title = "",
  detail = "",
  severity,
  size = 48,
}: {
  title?: string;
  detail?: string;
  severity?: AdviceSeverity;
  size?: number;
}) {
  const signs = pickSigns(title, detail, 1);
  const sign = signs[0];
  const label = sign?.name_mn || (severity === "urgent" ? "Яаралтай аюул" : "Анхааруулга");

  return (
    <span
      className="inline-grid shrink-0 place-items-center overflow-hidden rounded-2xl bg-soft"
      style={{ width: size, height: size }}
      title={label}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={sign ? signSrc(sign) : "/signs/svg/general-warning.svg"} alt={label} width={size} height={size} className="h-full w-full object-contain p-1" />
    </span>
  );
}

export function HazardSigns({
  title = "",
  detail = "",
  size = 48,
}: {
  title?: string;
  detail?: string;
  size?: number;
}) {
  const signs = pickSigns(title, detail, 2);
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      {signs.map((sign) => (
        <span
          key={sign.id}
          className="inline-grid place-items-center overflow-hidden rounded-2xl bg-soft"
          style={{ width: size, height: size }}
          title={sign.name_mn}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={signSrc(sign)} alt={sign.name_mn} width={size} height={size} className="h-full w-full object-contain p-1" />
        </span>
      ))}
    </span>
  );
}
