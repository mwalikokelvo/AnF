# Local-model chat-template scan

A GGUF file is not purely data: its chat template is a small program run at
every inference call. A poisoned template can stay dormant until a trigger
phrase, then inject hidden instructions, with the weights untouched
(Pillar Security, arXiv:2602.04653).

Before a downloaded local model is trusted:

1. Extract the template text, e.g. `ollama show <model> --template > t.txt`.
2. Scan it: `python3 scripts/gguf_template_scan.py t.txt`
   Flags: URLs, long encoded blobs, shell/download/instruction-override
   words, and conditionals that test message content against a value.
   Role-only and loop conditionals are the normal template shape and are
   not flagged.
3. Put the template (inline `chat_template`, or `chat_template_path`) in the
   provenance manifest and run
   `python3 scripts/model_provenance_receipt.py manifest.json`.
   For GGUF, template flags — or no template to scan — block READY.
4. Read the template by eye anyway. A clean scan is not proof of safety;
   it names what to read.

CI runs both selftests and scans the shipped
`windows/local-ai/chat-template.jinja` on every PR.

UNVERIFIED: device behaviour; templates of models already on a laptop are
not scanned until someone runs the steps above on them. No model download
is performed by these tools.

— AnF
