"use client";

import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "@/firebase";

export default function useNewQuoteCount(userId) {
  const [snapshot, setSnapshot] = useState(null);

  useEffect(() => {
    if (!userId) return;

    const pendingQuotes = query(
      collection(db, "quote_requests"),
      where("status", "in", ["new", "received"])
    );

    return onSnapshot(
      pendingQuotes,
      (result) => setSnapshot({ userId, count: result.size }),
      (error) => {
        setSnapshot(null);
        if (error.code !== "permission-denied") {
          console.error("New quote indicator failed:", error.code);
        }
      }
    );
  }, [userId]);

  return snapshot?.userId === userId ? (snapshot?.count ?? 0) : 0;
}
