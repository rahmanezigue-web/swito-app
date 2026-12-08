"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const gnf = (n: number) => Math.round(n).toLocaleString("fr-FR") + " GNF";

type Stats = {
  boutique: string;
  ca: number;
  caHier: number;
  articles: number;
  marge: number;
  top: { nom: string; quantite: number }[];
};

export default function Accueil() {
  const [etat, setEtat] = useState<"chargement" | "deconnecte" | "connecte">("chargement");
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);

  const charger = useCallback(async () => {
    const { data: liens } = await supabase
      .from("utilisateurs_boutique")
      .select("boutique_id")
      .limit(1);
    const bid = liens?.[0]?.boutique_id;
    if (!bid) {
      setErreur("Aucune boutique trouvée");
      return;
    }
    const { data: b } = await supabase.from("boutiques").select("nom").eq("id", bid).single();

    const debut = new Date();
    debut.setHours(0, 0, 0, 0);
    const hier = new Date(debut);
    hier.setDate(hier.getDate() - 1);

    const { data: ventes } = await supabase
      .from("ventes")
      .select("id, total, created_at")
      .eq("boutique_id", bid)
      .gte("created_at", hier.toISOString());
    const toutes = ventes ?? [];
    const ids = toutes.map((v) => v.id);

    let lignes: { vente_id: string; produit_id: string; quantite: number; prix_unitaire: number }[] = [];
    if (ids.length > 0) {
      const { data } = await supabase
        .from("lignes_vente")
        .select("vente_id, produit_id, quantite, prix_unitaire")
        .in("vente_id", ids);
      lignes = data ?? [];
    }

    const { data: prods } = await supabase
      .from("produits_boutique")
      .select("id, nom, prix_achat")
      .eq("boutique_id", bid);
    const produits = new Map((prods ?? []).map((p) => [p.id, p]));

    const ventesJour = toutes.filter((v) => new Date(v.created_at) >= debut);
    const idsJour = new Set(ventesJour.map((v) => v.id));
    const ca = ventesJour.reduce((s, v) => s + Number(v.total), 0);
    const caHier = toutes
      .filter((v) => new Date(v.created_at) < debut)
      .reduce((s, v) => s + Number(v.total), 0);

    const lignesJour = lignes.filter((l) => idsJour.has(l.vente_id));
    const articles = lignesJour.reduce((s, l) => s + Number(l.quantite), 0);

    let marge = 0;
    const parProduit = new Map<string, number>();
    for (const l of lignesJour) {
      const p = produits.get(l.produit_id);
      const q = Number(l.quantite);
      parProduit.set(l.produit_id, (parProduit.get(l.produit_id) ?? 0) + q);
      if (p && p.prix_achat !== null) {
        marge += q * (Number(l.prix_unitaire) - Number(p.prix_achat));
      }
    }
    const top = [...parProduit.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id, quantite]) => ({ nom: produits.get(id)?.nom ?? "Produit", quantite }));

    setStats({ boutique: b?.nom ?? "Ma boutique", ca, caHier, articles, marge, top });
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setEtat("connecte");
        charger();
      } else {
        setEtat("deconnecte");
      }
    });
  }, [charger]);

  async function seConnecter(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: motDePasse,
    });
    if (error) {
      setErreur(error.message);
      return;
    }
    setEtat("connecte");
    charger();
  }

  async function seDeconnecter() {
    await supabase.auth.signOut();
    setEtat("deconnecte");
    setStats(null);
  }

  if (etat === "chargement") {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 text-slate-500">
        Chargement…
      </main>
    );
  }

  if (etat === "deconnecte") {
    return (
      <main className="grid min-h-screen place-items-center bg-emerald-600 p-6">
        <form
          onSubmit={seConnecter}
          className="grid w-full max-w-sm gap-4 rounded-3xl bg-white p-6 shadow-xl"
        >
          <h1 className="text-center text-3xl font-extrabold text-emerald-700">SWÏTÖ</h1>
          <p className="text-center text-slate-500">Connectez-vous pour gérer votre boutique</p>
          <input
            type="email"
            placeholder="E-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white p-4 text-lg text-slate-900"
          />
          <input
            type="password"
            placeholder="Mot de passe"
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white p-4 text-lg text-slate-900"
          />
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 p-4 text-lg font-bold text-white active:scale-95"
          >
            Se connecter
          </button>
          {erreur && <p className="text-center text-red-600">{erreur}</p>}
        </form>
      </main>
    );
  }

   const evolution =
    stats && stats.caHier > 0
      ? Math.round(((stats.ca - stats.caHier) / stats.caHier) * 100)
      : null;

  const medailles = ["🥇", "🥈", "🥉"];
  const maxVendus = stats?.top[0]?.quantite ?? 1;

  return (
    <main className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-5xl p-4 pb-10 md:p-8">
        <header className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-emerald-700 md:text-3xl">SWÏTÖ</h1>
          <button onClick={seDeconnecter} className="text-sm text-slate-500 underline">
            Déconnexion
          </button>
        </header>

        {erreur && <p className="mb-3 text-red-600">{erreur}</p>}

        <div className="grid gap-6 md:grid-cols-5">
          <div className="grid content-start gap-6 md:col-span-3">
            <section className="rounded-3xl bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="font-bold text-slate-900">{stats?.boutique ?? "…"}</p>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                  Aujourd&apos;hui
                </span>
              </div>

              <p className="mt-5 text-sm text-slate-500">Chiffre d&apos;affaires du jour</p>
              <p className="text-4xl font-extrabold text-emerald-700 md:text-5xl">
                {gnf(stats?.ca ?? 0)}
              </p>
              <p className="mt-2">
                {evolution === null ? (
                  <span className="text-sm text-slate-400">Pas de ventes hier</span>
                ) : (
                  <span
                    className={`text-sm font-semibold ${
                      evolution >= 0 ? "text-emerald-600" : "text-red-500"
                    }`}
                  >
                    {evolution >= 0 ? "▲ +" : "▼ "}
                    {evolution} % par rapport à hier
                  </span>
                )}
              </p>

              <div className="mt-6 border-t border-slate-100 pt-4">
                <p className="text-sm text-slate-500">Articles vendus</p>
                <p className="text-3xl font-bold text-slate-900">{stats?.articles ?? 0}</p>
              </div>

              <p className="mt-4 text-xs text-slate-400">
                Marge estimée : {gnf(stats?.marge ?? 0)} (si prix d&apos;achat renseignés)
              </p>
            </section>

            <div>
              <p className="mb-3 text-sm font-semibold uppercase text-slate-500">
                Mes activités
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Link
                  href="/vente"
                  className="flex items-center gap-3 rounded-2xl bg-emerald-600 p-5 text-lg font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-95 sm:flex-col sm:items-start"
                >
                  <span className="text-3xl">🛒</span> Enregistrer une vente
                </Link>
                <Link
                  href="/produits/nouveau"
                  className="flex items-center gap-3 rounded-2xl bg-white p-5 text-lg font-bold text-slate-900 shadow-sm transition hover:bg-emerald-50 active:scale-95 sm:flex-col sm:items-start">
                  <span className="text-3xl">📦</span> Ajouter un produit
                </Link>
                <Link
                  href="/stock/reapprovisionner"
                  className="flex items-center gap-3 rounded-2xl bg-white p-5 text-lg font-bold text-slate-900 shadow-sm transition hover:bg-emerald-50 active:scale-95 sm:flex-col sm:items-start"
                >
                  <span className="text-3xl">🚚</span> Réapprovisionner le stock
                </Link>
              </div>
            </div>
          </div>

          <section className="content-start rounded-3xl bg-white p-6 shadow-sm md:col-span-2">
            <p className="mb-4 flex items-center gap-2 font-bold text-slate-900">
              <span className="text-amber-500">★</span> Meilleurs produits du jour
            </p>
            {stats && stats.top.length > 0 ? (
              <ol className="grid gap-5">
                {stats.top.map((p, i) => (
                  <li key={p.nom}>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">
                        <span className="mr-2 text-xl">{medailles[i]}</span>
                        {p.nom}
                      </span>
                      <span className="text-sm font-bold text-emerald-700">
                        {p.quantite} vendus
                      </span>
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-slate-100">
                      <div
                        className="h-2 rounded-full bg-emerald-500"
                        style={{ width: `${(p.quantite / maxVendus) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-slate-500">Aucune vente aujourd&apos;hui</p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}