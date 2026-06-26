// Vercel Serverless Function — api/find.js
// Riceve il profilo dal frontend, chiama Claude (con ricerca web) e restituisce i bonus.
// La chiave NON sta mai nel frontend: vive qui, come variabile d'ambiente ANTHROPIC_API_KEY.

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const p = req.body || {};

  const system = `Sei un esperto italiano di welfare, bonus statali, agevolazioni fiscali e crediti per cittadini e immigrati in Italia. Usa la ricerca web per trovare i bonus, le agevolazioni e i rimborsi ATTUALMENTE attivi (anno in corso) che questa persona ha buone probabilità di poter richiedere, in base al suo profilo. Includi bonus nazionali (INPS, Agenzia delle Entrate) e, se rilevanti, regionali per la sua regione.

Rispondi ESCLUSIVAMENTE con un oggetto JSON valido, senza testo prima o dopo, senza markdown. Struttura esatta:
{
 "totale_stimato": numero intero in euro che rappresenta la somma massima annua indicativa richiedibile (solo cifra, es. 4200),
 "riepilogo": "una frase breve e incoraggiante sul potenziale totale",
 "bonus": [
   {
     "nome": "nome del bonus/agevolazione",
     "importo": "stima importo, es. 'fino a 1.000 €/anno' o '480 €'",
     "perche": "in una frase, perché questa persona probabilmente ne ha diritto",
     "come": "in una frase, come si richiede (domanda INPS online, dichiarazione dei redditi, sportello comunale...)",
     "dove": "ente di riferimento, es. 'INPS' o 'Agenzia delle Entrate' o 'Comune di residenza'",
     "scadenza": "scadenza se esiste, altrimenti stringa vuota"
   }
 ],
 "nota": "una frase che ricorda di verificare requisiti e importi esatti sui siti ufficiali"
}

Massimo 4 bonus, i più rilevanti e di valore più alto per questo profilo. Sii conciso. Tutto in italiano.`;

  const userMsg = `Profilo della persona:
- Situazione familiare: ${p.famiglia}
- Reddito/ISEE indicativo: ${p.reddito}
- Lavoro: ${p.lavoro}
- Casa: ${p.casa}
- Età: ${p.eta}
- Regione: ${p.regione}
- Altre note: ${p.altro}

Trova i bonus e crediti attivi che gli spettano e rispondi solo con il JSON.`;

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 1500,
        system,
        messages: [{ role: "user", content: userMsg }],
        // La ricerca web tiene aggiornati i bonus. Costa pochi centesimi a ricerca:
        // se vuoi azzerare quel costo, togli la riga "tools" qui sotto (ma perdi l'aggiornamento live).
        tools: [{ type: "web_search_20250305", name: "web_search" }]
      })
    });

    const data = await r.json();

    const text = (data.content || [])
      .filter(b => b.type === "text")
      .map(b => b.text)
      .join("\n");

    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start === -1 || end === -1) {
      return res.status(502).json({ error: "Risposta non valida dal modello" });
    }

    const result = JSON.parse(text.slice(start, end + 1));
    return res.status(200).json(result);
  } catch (e) {
    return res.status(500).json({ error: "Errore del server" });
  }
}
