using System.Collections.Generic;
using UnityEngine;

// The Moth Council's budget meeting about lamps. Gallery CCVI, by Dusty.
//
// Sits on the "Moth Council" GameObject in CouncilChamber.unity. It never needs Unity's editor to be
// interesting, which is lucky, because Unity has never opened it. When it does play:
//   - each councillor flutters round the nearest lamp that is lit (a moth cannot help it);
//   - if no lamp is lit, the councillors sit down, which is how you know the oil has run out;
//   - Sir Bartholomew's gavel comes down every bonkInterval seconds (BONK), and the budget is read out;
//   - OnValidate checks that the line items add up to the total, so the Treasurer can sleep.
// Lamp_5 was bought by the motion, but there was nothing left for a bulb. Its Light stays off.
public class CouncilChamber : MonoBehaviour
{
    [System.Serializable]
    public class LineItem
    {
        public string item;
        public int glimmers;
    }

    [Tooltip("The whole year's money, in glimmers (one glimmer: one lamp, one night).")]
    public int totalBudget = 100;
    public List<LineItem> lineItems = new List<LineItem>();
    [Tooltip("The minutes of the meeting, as a TextAsset.")]
    public TextAsset minutes;
    public Transform gavel;
    public float bonkInterval = 4f;
    public Light[] lamps;
    public Transform[] councillors;
    public float flutterRadius = 0.2f;

    Quaternion gavelRest;
    float nextBonk;
    Vector3[] perches;

    void Start()
    {
        if (gavel != null) gavelRest = gavel.localRotation;
        nextBonk = Time.time + bonkInterval;
        perches = new Vector3[councillors.Length];
        for (int i = 0; i < councillors.Length; i++) perches[i] = councillors[i].position;
        Debug.Log("The Moth Council is in session. Budget: " + Spent() + " of " + totalBudget + " glimmers.");
    }

    void Update()
    {
        for (int i = 0; i < councillors.Length; i++)
        {
            Light lamp = NearestLit(councillors[i].position);
            if (lamp == null)
            {
                // No lamp lit: the councillor sits back down, wings folded.
                councillors[i].position = Vector3.Lerp(councillors[i].position, perches[i] + Vector3.down * 0.4f, Time.deltaTime);
                continue;
            }
            float t = Time.time * (1.7f + 0.31f * i) + i;
            Vector3 orbit = new Vector3(Mathf.Cos(t), 0.25f * Mathf.Sin(2.3f * t), Mathf.Sin(t)) * flutterRadius;
            Vector3 target = lamp.transform.position + Vector3.up * 0.12f + orbit;
            councillors[i].position = Vector3.Lerp(councillors[i].position, target, 3f * Time.deltaTime);
            councillors[i].LookAt(lamp.transform.position);
        }

        if (gavel != null)
        {
            if (Time.time >= nextBonk)
            {
                nextBonk = Time.time + bonkInterval;
                Debug.Log("BONK. Order, order. The line item for bonks stands at " + Glimmers("Bonks") + " glimmers.");
            }
            float since = bonkInterval - (nextBonk - Time.time);
            float swing = since < 0.25f ? Mathf.Sin(since / 0.25f * Mathf.PI) * 35f : 0f;
            gavel.localRotation = gavelRest * Quaternion.Euler(swing, 0f, 0f);
        }
    }

    Light NearestLit(Vector3 from)
    {
        Light best = null;
        float bestDistance = float.MaxValue;
        foreach (Light lamp in lamps)
        {
            if (lamp == null || !lamp.enabled || lamp.intensity <= 0f) continue;
            float d = Vector3.Distance(from, lamp.transform.position);
            if (d < bestDistance) { best = lamp; bestDistance = d; }
        }
        return best;
    }

    public int Spent()
    {
        int sum = 0;
        foreach (LineItem line in lineItems) sum += line.glimmers;
        return sum;
    }

    int Glimmers(string startsWith)
    {
        foreach (LineItem line in lineItems)
            if (line.item.StartsWith(startsWith)) return line.glimmers;
        return 0;
    }

    void OnValidate()
    {
        if (lineItems != null && Spent() != totalBudget)
            Debug.LogWarning("The budget does not balance: " + Spent() + " spent of " + totalBudget + ". Flutter abstains.");
    }
}
