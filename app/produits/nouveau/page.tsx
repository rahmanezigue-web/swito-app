"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase";

const unites = ["pièce", "sac", "kg", "litre", "bouteille", "carton", "boîte"];

const nombre = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));

export default function NouveauProduit() {
  const [connecte, setConnecte] = useState<boolean | null>(null);
  const [nom, setNom] = useState("");
  const [unite, setUnite] = useState("pièce");
  const [prixVente, setPrixVente] = useState("");
  const [prixAchat, setPrixAchat] = useState("");
  const [stock, setStock] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState<{ texte: string; ok: boolean } | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setConnecte(!!data.session));
  }, []);

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);

    if (!nom.trim()) {
      setMessage({ texte: "Le nom du produit est obligatoire", ok: false });
      return;
    }
    const pv = nombre(prixVente);
    if (prixVente.trim() === "" || Number.isNaN(pv) || pv < 0) {
      setMessage({ texte: "Indique un prix de vente valide", ok: false });
      return;
    }
    const pa = prixAchat.trim() === "" ? null : nombre(prixAchat);
    if (pa !== null && (Number.isNaN(pa) || pa < 0)) {
      setMessage({ texte: "Le prix d'achat n'est pas valide", ok: false });
      return;
    }
    const st = stock.trim() === "" ? 0 : nombre(stock);
    if (Number.isNaN(st) || st < 0) {
      setMessage({ texte: "Le stock n'est pas valide", ok: false });
      return;
    }

    setEnvoi(true);
    const { data: liens } = await supabase
      .from("utilisateurs_boutique")
      .select("boutique_id")
      .eq("role", "proprietaire")
      .limit(1);
    const bid = liens?.[0]?.boutique_id;
    if (!bid) {
      setEnvoi(false);
      setMessage({ texte: "Seul le propriétaire peut ajouter un produit", ok: false });
      return;
    }

    const { error } = await supabase.rpc("creer_produit", {
      p_boutique_id: bid,
      p_nom: nom,
      p_unite: unite,
      p_prix_vente: pv,
      p_prix_achat: pa,
      p_stock_initial: st,
    });
    setEnvoi(false);

    if (error) {
      setMessage({ texte: error.message, ok: false });
      return;
    }
    setMessage({ texte: `« ${nom.trim()} » ajouté ✓`, ok: true });
    setNom("");
    setPrixVente("");
    setPrixAchat("");
    setStock("");
    setUnite("pièce");
  }

  const champ =
    "w-full rounded-xl border border-slate-300 bg-white p-4 text-lg text-slate-900";

  if (connecte === null) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 text-slate-500">
        Chargement…
      </main>
    );
  }

  if (!connecte) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-6 text-center">
        <p className="text-slate-700">
          Vous n&apos;êtes pas connecté.{" "}
          <Link href="/" className="font-bold text-emerald-700 underline">
            Retour à l&apos;accueil
          </Link>
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-lg p-4 pb-10 md:p-8">
        <header className="mb-6">
          <Link href="/" className="text-lg font-bold text-emerald-700">
            ← Accueil
          </Link>
          <h1 className="mt-3 text-2xl font-extrabold text-slate-900">Ajouter un produit</h1>
        </header>

        <form onSubmit={enregistrer} className="grid gap-4 rounded-3xl bg-white p-6 shadow-sm">
          <label className="grid gap-1">
            <span className="text-sm font-semibold text-slate-600">Nom du produit *</span>
            <input
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              placeholder="Ex : Eau 1,5L"
              className={champ}
            />
          </label>

          <label className="grid gap-1">
            <span className="text-sm font-semibold text-slate-600">Unité</span>
            <select value={unite} onChange={(e) => setUnite(e.target.value)} className={champ}>
              {unites.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1">
            <span className="text-sm font-semibold text-slate-600">Prix de vente (GNF) *</span>
            <input
              inputMode="decimal"
              value={prixVente}
              onChange={(e) => setPrixVente(e.target.value)}
              placeholder="Ex : 5000"
              className={champ}
            />
          </label>

          <label className="grid gap-1">
            <span className="text-sm font-semibold text-slate-600">
              Prix d&apos;achat (GNF), facultatif
            </span>
            <input
              inputMode="decimal"
              value={prixAchat}
              onChange={(e) => setPrixAchat(e.target.value)}
              placeholder="Ex : 3500"
              className={champ}
            />
          </label>

          <label className="grid gap-1">
            <span className="text-sm font-semibold text-slate-600">Stock de départ</span>
            <input
              inputMode="decimal"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              placeholder="Ex : 24"
              className={champ}
            />
          </label>

          <button
            type="submit"
            disabled={envoi}
            className="rounded-2xl bg-emerald-600 p-4 text-lg font-extrabold text-white active:scale-95 disabled:opacity-60"
          >
            {envoi ? "Enregistrement…" : "Enregistrer le produit"}
          </button>

          {message && (
            <p
              className={`text-center font-semibold ${
                message.ok ? "text-emerald-700" : "text-red-600"
              }`}
            >
              {message.texte}
            </p>
          )}
        </form>
      </div>
    </main>
  );
}