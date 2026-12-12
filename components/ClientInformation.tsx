"use client";
import { useLanguage } from "@/components/Language";
import type { ClientDetails } from "@/lib/checkout-types";
export default function ClientInformation({ details }: { details: ClientDetails }) {
  const { t } = useLanguage();

  return (
    <fieldset className="client-fields">
      <legend>{t("Your information")}</legend>
      <label>
        {t("Full name")}
        <input
          name="full_name"
          autoComplete="off"
          required
          maxLength={201}
          defaultValue={details.full_name}
        />
      </label>
      <label>
        {t("Email address")}
        <input
          name="email"
          type="email"
          autoComplete="off"
          required
          maxLength={254}
          defaultValue={details.email}
        />
      </label>
      <label>
        {t("Phone number")}
        <input
          name="phone"
          type="tel"
          autoComplete="off"
          aria-describedby="phone-help"
          placeholder="0501234567"
          pattern="[0٠][5٥][0-9٠-٩]{8}|\+[1-9١-٩][0-9٠-٩]{7,14}"
          required
          maxLength={16}
          defaultValue={details.phone}
        />
      </label>
      <small id="phone-help">{t("Saudi mobile (05…) or international number (+966…).")}</small>
      <label>
        {t("Address")}
        <textarea
          name="address"
          autoComplete="off"
          required
          maxLength={500}
          rows={3}
          defaultValue={details.address}
        />
      </label>
    </fieldset>
  );
}
