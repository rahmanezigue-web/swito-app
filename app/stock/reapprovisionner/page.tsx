"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../../lib/supabase";

type Produit = { id: string; nom: string; unite: string; stock: number };
type Entree = { id: string; produit: string; quantite: number; date: string };

export default function Reapprovisionner() {
  const [connecte, setConnecte] = useState<boolean | null>(null);
  const [boutiqueId, setBoutiqueId] = useState<string | null>(null);
  const [produits, setProduits] = useState<Produit[]>([]);
  const [entrees, setEntrees] = useState<Entree[]>([]);
  const [recherche, setRecherche] = useState("");
  const [choisiId, setChoisiId] = useState<string | null>(null);
  const [quantite, setQuantite] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState<{ texte: string; ok: boolean } | null>(null);

  const charger = useCallback(async () => {
    const { data: liens } = await supabase
      .from("utilisateurs_boutique")
      .select("boutique_id")
      .limit(1);
    const bid = liens?.[0]?.boutique_id;
    if (!bid) {
      setMessage({ texte: "Aucune boutique trouvée", ok: false });
      return;
    }
    setBoutiqueId(bid);

    const [{ data: prods }, { data: stocks }, { data: mouvs }] = await Promise.all([
      supabase
        .from("produits_boutique")
        .select("id, nom, unite")
        .eq("boutique_id", bid)
        .eq("actif", true)
        .order("nom"),
      supabase.from("stock_produits").select("produit_id, stock").eq("boutique_id", bid),
      supabase
        .from("mouvements_stock")
        .select("id, produit_id, quantite, created_at")
        .eq("boutique_id", bid)
        .eq("type", "entree")
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

    const stockMap = new Map(
      (stocks ?? []).map((s) => [s.produit_id, Number(s.stock)] as [string, number])
    );
    const liste = (prods ?? []).map((p) => ({
      id: p.id as string,
      nom: p.nom as string,
      unite: p.unite as string,
      stock: stockMap.get(p.id) ?? 0,
    }));
    setProduits(liste);

    const noms = new Map(liste.map((p) => [p.id, p.nom] as [string, string]));
    setEntrees(
      (mouvs ?? []).map((m) => ({
        id: m.id as string,
        produit: noms.get(m.produit_id) ?? "Produit",
        quantite: Number(m.quantite),
        date: m.created_at as string,
      }))
    );
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setConnecte(!!data.session);
      if (data.session) charger();
    });
  }, [charger]);

  const affiches = useMemo(() => {
    const t = recherche.trim().toLowerCase();
    return t ? produits.filter((p) => p.nom.toLowerCase().includes(t)) : produits;
  }, [produits, recherche]);

  const choisi = produits.find((p) => p.id === choisiId) ?? null;

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (!choisi || !boutiqueId) {
      setMessage({ texte: "Choisis d'abord un produit", ok: false });
      return;
    }
    const q = Number(quantite.replace(/\s/g, "").replace(",", "."));
    if (quantite.trim() === "" || Number.isNaN(q) || q <= 0) {
      setMessage({ texte: "Indique une quantité supérieure à zéro", ok: false });
      return;
    }

    setEnvoi(true);
    const { data, error } = await supabase.rpc("reapprovisionner", {
      p_boutique_id: boutiqueId,
      p_produit_id: choisi.id,
      p_quantite: q,
    });
    setEnvoi(false);

    if (error) {
      setMessage({ texte: error.message, ok: false });
      return;
    }
    setMessage({ texte: `${choisi.nom} : nouveau stock ${Number(data)} ✓`, ok: true });
    setQuantite("");
    setChoisiId(null);
    setRecherche("");
    charger();
  }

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
          <h1 className="mt-3 text-2xl font-extrabold text-slate-900">Réapprovisionner</h1>
        </header>

        <form onSubmit={enregistrer} className="grid gap-4 rounded-3xl bg-white p-6 shadow-sm">
          <input
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Rechercher un produit…"
            className="w-full rounded-xl border border-slate-300 bg-white p-4 text-lg text-slate-900"
          />

          <ul className="grid max-h-72 gap-2 overflow-auto">
            {affiches.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setChoisiId(p.id)}
                  className={`flex w-full items-center justify-between rounded-xl border p-4 text-left ${
                    choisiId === p.id
                      ? "border-emerald-600 bg-emerald-50"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <span className="font-semibold text-slate-900">{p.nom}</span>
                  <span className="text-sm text-slate-500">
                    Stock : {p.stock} {p.unite}
                  </span>
                </button>
              </li>
            ))}
            {affiches.length === 0 && (
              <li className="p-2 text-center text-slate-500">Aucun produit trouvé</li>
            )}
          </ul>

          <label className="grid gap-1">
            <span className="text-sm font-semibold text-slate-600">
              Quantité reçue{choisi ? ` (${choisi.unite})` : ""}
            </span>
            <input
              inputMode="decimal"
              value={quantite}
              onChange={(e) => setQuantite(e.target.value)}
              placeholder="Ex : 24"
              className="w-full rounded-xl border border-slate-300 bg-white p-4 text-lg text-slate-900"
            />
          </label>

          <button
            type="submit"
            disabled={envoi}
            className="rounded-2xl bg-emerald-600 p-4 text-lg font-extrabold text-white active:scale-95 disabled:opacity-60"
          >
            {envoi
              ? "Enregistrement…"
              : choisi
              ? `Ajouter au stock : ${choisi.nom}`
              : "Ajouter au stock"}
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

        <p className="mb-2 mt-6 text-sm font-semibold uppercase text-slate-500">
          Dernières entrées
        </p>
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          {entrees.length > 0 ? (
            <ul className="grid gap-2">
              {entrees.map((en) => (
                <li key={en.id} className="flex justify-between text-slate-900">
                  <span>
                    {en.produit}
                    <span className="ml-2 text-xs text-slate-400">
                      {new Date(en.date).toLocaleString("fr-FR", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </span>
                  <span className="font-bold text-emerald-700">+{en.quantite}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-500">Aucune entrée récente</p>
          )}
        </div>
      </div>
    </main>
  );
}