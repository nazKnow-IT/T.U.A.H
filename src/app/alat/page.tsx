"use client";

import { Card, Empty, Pill, Screen, Toast, inDays, useBoard } from "@/components/ui";

export default function AlatPage() {
  const { board, error, flash, run } = useBoard();
  const rows = [...(board?.appliances ?? [])].sort((a, b) => (a.service_in ?? 9999) - (b.service_in ?? 9999));

  return (
    <Screen title="Alat rumah" sub="Waranti dan jadual servis">
      {!board ? <Empty>Memuat...</Empty> : rows.length === 0 ? <Empty>Tiada alat lagi.</Empty> : (
        <ul className="flex flex-col gap-3">
          {rows.map((a) => {
            const svc = a.service_in;
            const wr = a.warranty_in;
            return (
              <li key={a.id}>
                <Card>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-bold">{a.name}</h2>
                      <p className="text-xs text-tx3">{[a.brand, a.room].filter(Boolean).join(" · ")}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {svc !== null
                          ? <Pill tone={svc < 0 ? "bad" : svc <= 14 ? "warn" : "ok"}>{svc < 0 ? `servis lewat ${-svc} hari` : `servis ${inDays(svc)}`}</Pill>
                          : <Pill>tiada jadual servis</Pill>}
                        {wr !== null && (
                          <Pill tone={wr < 0 ? "muted" : wr <= 30 ? "warn" : "ok"}>
                            {wr < 0 ? "waranti tamat" : `waranti ${inDays(wr)}`}
                          </Pill>
                        )}
                      </div>
                      {a.last_service && <p className="mt-2 text-xs text-tx3">Servis terakhir: {a.last_service}</p>}
                    </div>
                    {svc !== null && (
                      <button onClick={() => run("log_service", { appliance: a.name }, () => `${a.name} diservis hari ini.`)}
                        className="min-h-11 shrink-0 rounded-full border border-edge px-4 text-xs font-semibold text-tx2 hover:border-gold hover:text-gold">
                        Dah servis
                      </button>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <Toast flash={flash} error={error} />
    </Screen>
  );
}
