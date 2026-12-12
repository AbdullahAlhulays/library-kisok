import type { ClientDetails } from "@/lib/checkout-types";
export default function ClientInformation({ details }: { details: ClientDetails }) {
  return (
    <fieldset className="client-fields">
      <legend>Your information</legend>
      <label>
        Full name
        <input
          name="full_name"
          autoComplete="off"
          required
          maxLength={201}
          defaultValue={details.full_name}
        />
      </label>
      <label>
        Email address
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
        Phone number
        <input
          name="phone"
          type="tel"
          autoComplete="off"
          aria-describedby="phone-help"
          placeholder="0501234567"
          pattern="05[0-9]{8}|\+[1-9][0-9]{7,14}"
          required
          maxLength={16}
          defaultValue={details.phone}
        />
      </label>
      <small id="phone-help">Saudi mobile (05…) or international number (+966…).</small>
      <label>
        Address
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
