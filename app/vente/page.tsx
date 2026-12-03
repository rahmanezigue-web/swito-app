"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";
import Link from "next/link";

type Produit = {
  id: string;
  nom: string;
  unite: string;
  prix_vente: number;
  favori: boolean;
  stock: number;
};

const gnf = (n: number) => Math.round(n).toLocaleString("fr-FR") + " GNF";

export default function Home() {
  const [etat, setEtat] = useState<"chargement" | "deconnecte" | "connecte">("chargement");
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [boutiqueId, setBoutiqueId] = useState<string | null>(null);
  const [produits, setProduits] = useState<Produit[]>([]);
  const [panier, setPanier] = useState<Record<string, number>>({});
  const [recherche, setRecherche] = useState("");
  const [ventesJour, setVentesJour] = useState(0);
  const [articlesJour, setArticlesJour] = useState(0);
  const [message, setMessage] = useState<{ texte: string; ok: boolean } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const venteRef = useRef<string | null>(null);

  const afficher = (texte: string, ok: boolean) => {
    setMessage({ texte, ok });
    setTimeout(() => setMessage(null), 3000);
  };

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

    const [{ data: prods }, { data: stocks }] = await Promise.all([
      supabase
        .from("produits_boutique")
        .select("id, nom, unite, prix_vente, favori")
        .eq("boutique_id", bid)
        .eq("actif", true)
        .order("nom"),
      supabase.from("stock_produits").select("produit_id, stock").eq("boutique_id", bid),
    ]);
    const stockMap = new Map((stocks ?? []).map((s) => [s.produit_id, Number(s.stock)]));
    setProduits(
      (prods ?? []).map((p) => ({
        ...p,
        prix_vente: Number(p.prix_vente),
        stock: stockMap.get(p.id) ?? 0,
      }))
    );

    const debut = new Date();
    debut.setHours(0, 0, 0, 0);
    const { data: ventes } = await supabase
      .from("ventes")
      .select("id, total")
      .eq("boutique_id", bid)
      .gte("created_at", debut.toISOString());
    setVentesJour((ventes ?? []).reduce((s, v) => s + Number(v.total), 0));
    const ids = (ventes ?? []).map((v) => v.id);
    if (ids.length > 0) {
      const { data: lignes } = await supabase
        .from("lignes_vente")
        .select("quantite")
        .in("vente_id", ids);
      setArticlesJour((lignes ?? []).reduce((s, l) => s + Number(l.quantite), 0));
    } else {
      setArticlesJour(0);
    }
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
    setProduits([]);
    setPanier({});
  }

  function ajouter(p: Produit) {
    venteRef.current = null;
    setPanier((c) => {
      const q = c[p.id] ?? 0;
      if (q + 1 > p.stock) return c;
      return { ...c, [p.id]: q + 1 };
    });
  }

  function retirer(id: string) {
    venteRef.current = null;
    setPanier((c) => {
      const q = (c[id] ?? 0) - 1;
      const n = { ...c };
      if (q <= 0) delete n[id];
      else n[id] = q;
      return n;
    });
  }

  const lignes = useMemo(
    () =>
      produits
        .filter((p) => (panier[p.id] ?? 0) > 0)
        .map((p) => ({ produit: p, quantite: panier[p.id] })),
    [produits, panier]
  );
  const total = lignes.reduce((s, l) => s + l.produit.prix_vente * l.quantite, 0);

  const affiches = useMemo(() => {
    const t = recherche.trim().toLowerCase();
    return t
      ? produits.filter((p) => p.nom.toLowerCase().includes(t))
      : produits.filter((p) => p.favori).slice(0, 5);
  }, [produits, recherche]);

  async function valider() {
    if (!boutiqueId || envoi || lignes.length === 0) return;
    setEnvoi(true);
    if (!venteRef.current) venteRef.current = crypto.randomUUID();
    const { error } = await supabase.rpc("enregistrer_vente", {
      p_boutique_id: boutiqueId,
      p_client_uuid: venteRef.current,
      p_lignes: lignes.map((l) => ({ produit_id: l.produit.id, quantite: l.quantite })),
    });
    setEnvoi(false);
    if (error) {
      afficher(error.message, false);
      return;
    }
    venteRef.current = null;
    setPanier({});
    setRecherche("");
    afficher("Vente enregistrée ✓", true);
    charger();
  }

  if (etat === "chargement") {
    return (
      <main className="min-h-screen grid place-items-center bg-slate-50 text-slate-500">
        Chargement…
      </main>
    );
  }

  if (etat === "deconnecte") {
    return (
      <main className="min-h-screen grid place-items-center bg-emerald-600 p-6">
        <form
          onSubmit={seConnecter}
          className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-xl grid gap-4"
        >
          <h1 className="text-3xl font-extrabold text-center text-emerald-700">SWÏTÖ</h1>
          <p className="text-center text-slate-500">Connectez-vous pour vendre</p>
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

  return (
    <main
      className={`mx-auto min-h-screen max-w-md bg-slate-50 p-4 ${
        lignes.length > 0 ? "pb-80" : "pb-8"
      }`}
    >
      <header className="mb-4 flex items-center justify-between">
        <Link href="/" className="text-lg font-bold text-emerald-700">← Accueil</Link>
        <button onClick={seDeconnecter} className="text-sm text-slate-500 underline">
          Déconnexion
        </button>
      </header>

      <section className="mb-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-emerald-600 p-4 text-white">
          <p className="text-sm opacity-90">Ventes du jour</p>
          <p className="text-xl font-bold">{gnf(ventesJour)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Articles vendus</p>
          <p className="text-xl font-bold text-slate-900">{articlesJour}</p>
        </div>
      </section>

      <input
        type="search"
        placeholder="Rechercher un produit…"
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
        className="w-full rounded-2xl border border-slate-300 bg-white p-4 text-lg text-slate-900"
      />

      <p className="mb-2 mt-4 text-sm font-semibold uppercase text-slate-500">
        {recherche.trim() ? "Résultats" : "Favoris"}
      </p>

      <div className="grid grid-cols-2 gap-3">
        {affiches.map((p) => {
          const q = panier[p.id] ?? 0;
          const restant = p.stock - q;
          return (
            <button
              key={p.id}
              onClick={() => ajouter(p)}
              disabled={restant <= 0}
              className={`relative rounded-2xl bg-white p-4 text-left shadow-sm transition active:scale-95 ${
                restant <= 0 ? "opacity-50" : ""
              }`}
            >
              {q > 0 && (
                <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-emerald-600 text-sm font-bold text-white">
                  {q}
                </span>
              )}
              <p className="pr-6 font-bold text-slate-900">{p.nom}</p>
              <p className="mt-1 font-semibold text-emerald-700">{gnf(p.prix_vente)}</p>
              <p className="mt-1 text-xs text-slate-500">
                {restant <= 0 ? "Rupture" : `Stock : ${restant}`}
              </p>
            </button>
          );
        })}
      </div>
      {affiches.length === 0 && (
        <p className="mt-6 text-center text-slate-500">Aucun produit trouvé</p>
      )}

      {message && (
        <div
          className={`fixed inset-x-4 top-4 z-50 mx-auto max-w-md rounded-xl p-4 text-center font-bold text-white ${
            message.ok ? "bg-emerald-600" : "bg-red-600"
          }`}
        >
          {message.texte}
        </div>
      )}

      {lignes.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 rounded-t-3xl bg-white p-4 shadow-[0_-4px_20px_rgba(0,0,0,0.15)]">
          <div className="mx-auto max-w-md">
            <ul className="max-h-48 divide-y divide-slate-100 overflow-auto">
              {lignes.map(({ produit, quantite }) => (
                <li key={produit.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{produit.nom}</p>
                    <p className="text-sm text-slate-500">
                      {gnf(produit.prix_vente * quantite)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => retirer(produit.id)}
                      className="h-10 w-10 rounded-full bg-slate-100 text-xl font-bold text-slate-900"
                    >
                      −
                    </button>
                    <span className="w-6 text-center font-bold text-slate-900">{quantite}</span>
                    <button
                      onClick={() => ajouter(produit)}
                      disabled={quantite >= produit.stock}
                      className="h-10 w-10 rounded-full bg-emerald-600 text-xl font-bold text-white disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <button
              onClick={valider}
              disabled={envoi}
              className="mt-3 w-full rounded-2xl bg-emerald-600 p-4 text-lg font-extrabold text-white active:scale-95 disabled:opacity-60"
            >
              {envoi ? "Enregistrement…" : `Valider la vente · ${gnf(total)}`}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}