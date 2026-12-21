export default function Placeholder({ title, description }) {
  return (
    <>
      <section className="mb-6">
        <h1 className="m-0 text-[25px] font-bold tracking-tight">{title}</h1>
        <p className="mt-2 text-muted">{description}</p>
      </section>
      <section className="rounded-xl border border-line bg-white p-10 text-center text-muted shadow-card">
        <strong className="block text-ink">Coming in a later phase</strong>
      </section>
    </>
  );
}
