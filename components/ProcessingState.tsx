export default function ProcessingState({ purchase }: { purchase: boolean }) {
  return (
    <div className="checkout-processing" role="status" aria-live="polite">
      <span className="checkout-spinner" aria-hidden="true" />
      <h2>{purchase ? "Processing simulated payment" : "Confirming your borrowing"}</h2>
      <p>Please keep this page open while we confirm your transaction.</p>
    </div>
  );
}
