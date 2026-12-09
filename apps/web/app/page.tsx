"use client";

import { useState } from "react";

import { api, type ParsedMeal } from "../lib/api";
import styles from "../styles/index.module.css";

export default function Web() {
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [meal, setMeal] = useState<ParsedMeal | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = description.trim();
    if (!text || loading) return;

    setLoading(true);
    setError(null);
    setMeal(null);

    try {
      const result = await api.parseMeal(text);
      setMeal(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className={styles.container}>
      <h1 className={styles.title}>Macro-Mate</h1>
      <p className={styles.subtitle}>
        Describe a meal in plain English and get the macros.
      </p>

      <form className={styles.form} onSubmit={handleSubmit}>
        <textarea
          className={styles.input}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. 2 eggs, a slice of toast, and a black coffee"
          rows={3}
          disabled={loading}
        />
        <button
          className={styles.button}
          type="submit"
          disabled={loading || description.trim().length === 0}
        >
          {loading ? "Analyzing…" : "Get macros"}
        </button>
      </form>

      {error && <p className={styles.error}>{error}</p>}

      {meal && (
        <section className={styles.results}>
          <div className={styles.totals}>
            <Stat label="Calories" value={`${Math.round(meal.total_kcal)}`} />
            <Stat label="Protein" value={`${round1(meal.total_protein_g)} g`} />
            <Stat label="Carbs" value={`${round1(meal.total_carbs_g)} g`} />
            <Stat label="Fat" value={`${round1(meal.total_fat_g)} g`} />
          </div>

          <table className={styles.table}>
            <thead>
              <tr>
                <th>Food</th>
                <th>Grams</th>
                <th>Kcal</th>
                <th>P</th>
                <th>C</th>
                <th>F</th>
              </tr>
            </thead>
            <tbody>
              {meal.items.map((item, i) => (
                <tr key={`${item.food}-${i}`}>
                  <td className={styles.foodCell}>{item.food}</td>
                  <td>{round1(item.grams)}</td>
                  <td>{Math.round(item.kcal)}</td>
                  <td>{round1(item.protein_g)}</td>
                  <td>{round1(item.carbs_g)}</td>
                  <td>{round1(item.fat_g)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {meal.notes && <p className={styles.notes}>{meal.notes}</p>}
        </section>
      )}
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.stat}>
      <span className={styles.statValue}>{value}</span>
      <span className={styles.statLabel}>{label}</span>
    </div>
  );
}

/** Round to 1 decimal, dropping a trailing .0 (e.g. 12.0 -> "12"). */
function round1(n: number): string {
  return (Math.round(n * 10) / 10).toString();
}
