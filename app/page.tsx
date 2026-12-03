"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export default function Home() {
  const [message, setMessage] = useState("Test en cours...");

  useEffect(() => {
    supabase
      .from("catalogue_produits")
      .select("id")
      .limit(1)
      .then(({ error }) => {
        setMessage(error ? "Erreur : " + error.message : "Connexion à Supabase OK");
      });
  }, []);

  return <main style={{ padding: 40, fontSize: 24 }}>{message}</main>;
}