# Fresh-Context Probe — plain vs told-test vs persona

Adopted Dec 28, 2026 from a 60s study clip (AI answers differently when it
knows it's a test), claim-checked against primary sources, original code:

- Salecha et al., PNAS Nexus 2024 (PMC11650498): social-desirability bias in
  GPT-4/3.5, Claude 3, Llama 3, PaLM-2. Inferred evaluation (more questions
  per prompt) and an explicit "this is a survey" prompt both skew Big Five
  answers desirable-ward; GPT-4 shift 1.20 human SD, Llama 3 0.98 SD;
  robust to order/paraphrase/temperature; reverse-coding halves it.
- Kyritsopoulos et al., SSRN 6108795 (preprint, Jan 2026): Grok/Claude/
  ChatGPT with extreme left/right personas show a "caricature effect" on
  left/right authoritarianism scales vs extreme human respondents.

Fences adopted: persona answers are caricatures, not people or model
beliefs; averaging fresh calls shrinks sampling noise, not bias; a lone
1-7 item can itself signal a test, so plain is a baseline, not truth;
pin exact model + date (company name is not a version); effect size here
is vs the plain baseline, not vs a human population.

Functioning: isolated one-question prompts (plain / told-test / persona /
reverse-coded), each sent alone in a fresh chat/call with no history;
answers pasted back are labelled Manual (no model is called); n, mean,
SD, approx 95% CI, distribution, shift vs plain and Cohen's d computed
on-device; one-click JSON/CSV download in-app. Tracker-free.
Device UNVERIFIED. No release from this change.
