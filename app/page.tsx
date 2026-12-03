"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Ligne = { produit_id: string; nom: string; stock: number };

export default function Home() {
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [connecte, setConnecte] = useState(false);
  const [erreur, setErreur] = useState("");
  const [produits, setProduits] = useState<Ligne[]>([]);

  async function charger() {
    const { data, error } = await supabase
      .from("stock_produits")
      .select("produit_id, nom, stock")
      .order("nom");
    if (error) setErreur(error.message);
    else setProduits(data ?? []);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setConnecte(true);
        charger();
      }
    });
  }, []);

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
    setConnecte(true);
    charger();
  }

  async function seDeconnecter() {
    await supabase.auth.signOut();
    setConnecte(false);
    setProduits([]);
  }

  return (
    <main style={{ padding: 24, maxWidth: 420, margin: "0 auto", fontSize: 18 }}>
      <h1 style={{ fontSize: 28, marginBottom: 16 }}>SWÏTÖ</h1>

      {!connecte ? (
        <form onSubmit={seConnecter} style={{ display: "grid", gap: 12 }}>
          <input
            type="email"
            placeholder="E-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{ padding: 10, border: "1px solid #999" }}
          />
          <input
            type="password"
            placeholder="Mot de passe"
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
            style={{ padding: 10, border: "1px solid #999" }}
          />
          <button type="submit" style={{ padding: 12, background: "#111", color: "#fff" }}>
            Se connecter
          </button>
          {erreur && <p style={{ color: "red" }}>{erreur}</p>}
        </form>
      ) : (
        <div>
          <h2 style={{ marginBottom: 8 }}>Produits et stock</h2>
          {erreur && <p style={{ color: "red" }}>{erreur}</p>}
          <ul>
            {produits.map((p) => (
              <li key={p.produit_id}>
                {p.nom} : {Number(p.stock)}
              </li>
            ))}
          </ul>
          <button onClick={seDeconnecter} style={{ marginTop: 16, padding: 10, border: "1px solid #999" }}>
            Se déconnecter
          </button>
        </div>
      )}
    </main>
  );
}