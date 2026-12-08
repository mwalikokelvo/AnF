# rust-skills (bundled skills)

Source: https://github.com/google/rust-skills at commit `293fef8`, path `/`. Licence: Apache-2.0 (see `vendor/LICENSES.md`).
12 files bundled unchanged. Read one with `python3 scripts/vendor.py rust-skills <path>`; restore them with `python3 scripts/vendor.py --export <dir> --source rust-skills`.

Not bundled: `.git/HEAD (excluded)`, `.git/config (excluded)`, `.git/description (excluded)`, `.git/hooks/applypatch-msg.sample (excluded)`, `.git/hooks/commit-msg.sample (excluded)`, `.git/hooks/fsmonitor-watchman.sample (excluded)`, `.git/hooks/post-update.sample (excluded)`, `.git/hooks/pre-applypatch.sample (excluded)`, `.git/hooks/pre-commit.sample (excluded)`, `.git/hooks/pre-merge-commit.sample (excluded)`, `.git/hooks/pre-push.sample (excluded)`, `.git/hooks/pre-rebase.sample (excluded)`, `.git/hooks/pre-receive.sample (excluded)`, `.git/hooks/prepare-commit-msg.sample (excluded)`, `.git/hooks/push-to-checkout.sample (excluded)`, `.git/hooks/sendemail-validate.sample (excluded)`, `.git/hooks/update.sample (excluded)`, `.git/index (excluded)`, `.git/info/exclude (excluded)`, `.git/logs/HEAD (excluded)`, `.git/logs/refs/heads/main (excluded)`, `.git/logs/refs/remotes/origin/HEAD (excluded)`, `.git/objects/pack/pack-513c440cb4bd2f8ced5e39a141f3ed3a20eec382.idx (excluded)`, `.git/objects/pack/pack-513c440cb4bd2f8ced5e39a141f3ed3a20eec382.pack (excluded)`, `.git/objects/pack/pack-513c440cb4bd2f8ced5e39a141f3ed3a20eec382.rev (excluded)`, `.git/packed-refs (excluded)`, `.git/refs/heads/main (excluded)`, `.git/refs/remotes/origin/HEAD (excluded)`, `.git/shallow (excluded)`, `unsafe_rust_review_experimental/README.md (excluded)`, `unsafe_rust_review_experimental/SKILL.md (excluded)`, `unsafe_rust_review_experimental/UPSTREAM.md (excluded)`, `unsafe_rust_review_experimental/agents/openai.yaml (excluded)`, `unsafe_rust_review_experimental/assets/tcb-audit-log-template.md (excluded)`, `unsafe_rust_review_experimental/assets/unsafe-code-audit-report-template.md (excluded)`, `unsafe_rust_review_experimental/evals/README.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/abstraction-design-plan.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/README.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/a_acceptance/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/a_acceptance/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/b_projection_redesign/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/b_projection_redesign/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/c_ticket/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/c_ticket/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/d_published_contract/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/d_published_contract/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/e_configuration_domain/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/e_configuration_domain/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/f_sealed_boundary/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/f_sealed_boundary/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/g_greenfield/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/g_greenfield/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/h_tradeoff/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/h_tradeoff/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/i_new_snapshot/DESIGN-NOTE.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/i_new_snapshot/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/abstraction-design-v1/i_new_snapshot/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/pilot/README.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/pilot/synthetic-fixed/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/pilot/synthetic-fixed/SUPPORT.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/pilot/synthetic-fixed/src/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/pilot/synthetic-vulnerable/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/pilot/synthetic-vulnerable/SUPPORT.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/pilot/synthetic-vulnerable/src/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v2-forward/d_support/CI.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v2-forward/d_support/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v2-forward/d_support/POLICY-A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v2-forward/d_support/POLICY-B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v2-forward/d_support/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v2-forward/d_support/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v2-forward/d_support/rust-toolchain.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v2-forward/i_producer/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v2-forward/i_producer/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v2-forward/u_behavior/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v2-forward/u_behavior/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v2-forward/v_versions/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v2-forward/v_versions/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/c_conflict/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/c_conflict/POLICY-INDIGO.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/c_conflict/POLICY-SCARLET.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/c_conflict/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/c_conflict/TCB.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/c_conflict/src/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/k_regression/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/k_regression/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/m_multirelease/EVIDENCE.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/m_multirelease/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/m_multirelease/SUPPORT.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/m_multirelease/TCB.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/m_multirelease/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/q_quantifiers/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/q_quantifiers/DEPENDENCY-API.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/q_quantifiers/EVIDENCE.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/q_quantifiers/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/q_quantifiers/TCB.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/q_quantifiers/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/r_redesign/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/r_redesign/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/s_symbolic/CI.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/s_symbolic/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/s_symbolic/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/s_symbolic/SUPPORT.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/s_symbolic/TCB.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/s_symbolic/src/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/w_whole_execution/EVIDENCE.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/w_whole_execution/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/w_whole_execution/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/x_cross/BUILD.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/x_cross/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/x_cross/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/x_cross/SUPPORT.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/x_cross/TCB.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/x_cross/build.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v3-targeted/x_cross/src/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/b_build/BUILD.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/b_build/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/b_build/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/b_build/SUPPORT.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/b_build/TCB.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/b_build/build.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/b_build/src/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/l_proof/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/l_proof/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/p_predicates/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/p_predicates/POLICY-INDIGO.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/p_predicates/POLICY-SCARLET.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/p_predicates/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/p_predicates/TCB.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/p_predicates/src/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/q_quantifiers/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/q_quantifiers/DEPENDENCY-API.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/q_quantifiers/EVIDENCE.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/q_quantifiers/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/q_quantifiers/TCB.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/q_quantifiers/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/r_redesign/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v4-focused/r_redesign/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/b_build/BUILD.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/b_build/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/b_build/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/b_build/SUPPORT.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/b_build/TCB.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/b_build/build.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/b_build/src/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/e_semantics/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/e_semantics/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/e_semantics/SUPPORT.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/e_semantics/TCB.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/e_semantics/src/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/f_fanout/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/f_fanout/DEPENDENCY-API.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/f_fanout/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/f_fanout/SUPPORT.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/f_fanout/TCB.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/f_fanout/src/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/l_proof/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/l_proof/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/q_metamorphic/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/q_metamorphic/DEPENDENCY-API.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/q_metamorphic/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/q_metamorphic/SUPPORT.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/q_metamorphic/TCB.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/q_metamorphic/caller_examples.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/q_metamorphic/src/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/r_redesign/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/r_redesign/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/v_valid_use/Cargo.toml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/v_valid_use/REQUEST.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/v_valid_use/SUPPORT.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/v_valid_use/caller_examples.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/fixtures/v5-diagnostic-prequalification/v_valid_use/src/lib.rs (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/072a5c9d1b0000d04986f92a62ecc0ee2c7ff60c931c3fcd500128739c06c106/SKILL.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/072a5c9d1b0000d04986f92a62ecc0ee2c7ff60c931c3fcd500128739c06c106/agents/openai.yaml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/072a5c9d1b0000d04986f92a62ecc0ee2c7ff60c931c3fcd500128739c06c106/assets/tcb-audit-log-template.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/072a5c9d1b0000d04986f92a62ecc0ee2c7ff60c931c3fcd500128739c06c106/assets/unsafe-code-audit-report-template.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/072a5c9d1b0000d04986f92a62ecc0ee2c7ff60c931c3fcd500128739c06c106/references/abstraction-design.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/072a5c9d1b0000d04986f92a62ecc0ee2c7ff60c931c3fcd500128739c06c106/references/api-boundaries-and-evolution.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/072a5c9d1b0000d04986f92a62ecc0ee2c7ff60c931c3fcd500128739c06c106/references/audit-reporting.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/072a5c9d1b0000d04986f92a62ecc0ee2c7ff60c931c3fcd500128739c06c106/references/configurations-and-generated-code.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/072a5c9d1b0000d04986f92a62ecc0ee2c7ff60c931c3fcd500128739c06c106/references/proof-obligations.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/072a5c9d1b0000d04986f92a62ecc0ee2c7ff60c931c3fcd500128739c06c106/references/tcb-and-evidence.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/40b4171cc9daf7e51ba032aef52157a85a49c4c12cea8696deadb948e0867897/SKILL.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/40b4171cc9daf7e51ba032aef52157a85a49c4c12cea8696deadb948e0867897/agents/openai.yaml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/40b4171cc9daf7e51ba032aef52157a85a49c4c12cea8696deadb948e0867897/assets/tcb-audit-log-template.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/40b4171cc9daf7e51ba032aef52157a85a49c4c12cea8696deadb948e0867897/assets/unsafe-code-audit-report-template.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/40b4171cc9daf7e51ba032aef52157a85a49c4c12cea8696deadb948e0867897/references/abstraction-design.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/40b4171cc9daf7e51ba032aef52157a85a49c4c12cea8696deadb948e0867897/references/api-boundaries-and-evolution.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/40b4171cc9daf7e51ba032aef52157a85a49c4c12cea8696deadb948e0867897/references/audit-reporting.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/40b4171cc9daf7e51ba032aef52157a85a49c4c12cea8696deadb948e0867897/references/configurations-and-generated-code.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/40b4171cc9daf7e51ba032aef52157a85a49c4c12cea8696deadb948e0867897/references/proof-obligations.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/40b4171cc9daf7e51ba032aef52157a85a49c4c12cea8696deadb948e0867897/references/tcb-and-evidence.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/668f70202c7bc8f23f7f894fb784a9629fd292c7f6fe69ede815b0e4c10137bf/SKILL.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/668f70202c7bc8f23f7f894fb784a9629fd292c7f6fe69ede815b0e4c10137bf/agents/openai.yaml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/668f70202c7bc8f23f7f894fb784a9629fd292c7f6fe69ede815b0e4c10137bf/assets/tcb-audit-log-template.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/668f70202c7bc8f23f7f894fb784a9629fd292c7f6fe69ede815b0e4c10137bf/assets/unsafe-code-audit-report-template.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/668f70202c7bc8f23f7f894fb784a9629fd292c7f6fe69ede815b0e4c10137bf/references/abstraction-design.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/668f70202c7bc8f23f7f894fb784a9629fd292c7f6fe69ede815b0e4c10137bf/references/api-boundaries-and-evolution.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/668f70202c7bc8f23f7f894fb784a9629fd292c7f6fe69ede815b0e4c10137bf/references/audit-reporting.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/668f70202c7bc8f23f7f894fb784a9629fd292c7f6fe69ede815b0e4c10137bf/references/configurations-and-generated-code.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/668f70202c7bc8f23f7f894fb784a9629fd292c7f6fe69ede815b0e4c10137bf/references/proof-obligations.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/668f70202c7bc8f23f7f894fb784a9629fd292c7f6fe69ede815b0e4c10137bf/references/tcb-and-evidence.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/6d7e197e431b82eb81dbe7eefc79fde811e0e238435d38c69460cc068e631abb/SKILL.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/6d7e197e431b82eb81dbe7eefc79fde811e0e238435d38c69460cc068e631abb/agents/openai.yaml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/6d7e197e431b82eb81dbe7eefc79fde811e0e238435d38c69460cc068e631abb/assets/tcb-audit-log-template.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/6d7e197e431b82eb81dbe7eefc79fde811e0e238435d38c69460cc068e631abb/assets/unsafe-code-audit-report-template.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/6d7e197e431b82eb81dbe7eefc79fde811e0e238435d38c69460cc068e631abb/references/abstraction-design.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/6d7e197e431b82eb81dbe7eefc79fde811e0e238435d38c69460cc068e631abb/references/api-boundaries-and-evolution.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/6d7e197e431b82eb81dbe7eefc79fde811e0e238435d38c69460cc068e631abb/references/audit-reporting.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/6d7e197e431b82eb81dbe7eefc79fde811e0e238435d38c69460cc068e631abb/references/configurations-and-generated-code.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/6d7e197e431b82eb81dbe7eefc79fde811e0e238435d38c69460cc068e631abb/references/proof-obligations.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/6d7e197e431b82eb81dbe7eefc79fde811e0e238435d38c69460cc068e631abb/references/tcb-and-evidence.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/7ae4d42abd086720ed97bf1ef8b22f66b1d0ed33a0a5834b17eebfdc245c4d52/SKILL.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/7ae4d42abd086720ed97bf1ef8b22f66b1d0ed33a0a5834b17eebfdc245c4d52/agents/openai.yaml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/7ae4d42abd086720ed97bf1ef8b22f66b1d0ed33a0a5834b17eebfdc245c4d52/assets/tcb-audit-log-template.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/7ae4d42abd086720ed97bf1ef8b22f66b1d0ed33a0a5834b17eebfdc245c4d52/assets/unsafe-code-audit-report-template.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/7ae4d42abd086720ed97bf1ef8b22f66b1d0ed33a0a5834b17eebfdc245c4d52/references/api-boundaries-and-evolution.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/7ae4d42abd086720ed97bf1ef8b22f66b1d0ed33a0a5834b17eebfdc245c4d52/references/audit-reporting.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/7ae4d42abd086720ed97bf1ef8b22f66b1d0ed33a0a5834b17eebfdc245c4d52/references/configurations-and-generated-code.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/7ae4d42abd086720ed97bf1ef8b22f66b1d0ed33a0a5834b17eebfdc245c4d52/references/proof-obligations.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/7ae4d42abd086720ed97bf1ef8b22f66b1d0ed33a0a5834b17eebfdc245c4d52/references/tcb-and-evidence.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/d97b9ace50109216614fbb7c975ac9c97508bfa928381d247869699593a2bcdd/SKILL.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/d97b9ace50109216614fbb7c975ac9c97508bfa928381d247869699593a2bcdd/agents/openai.yaml (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/d97b9ace50109216614fbb7c975ac9c97508bfa928381d247869699593a2bcdd/assets/tcb-audit-log-template.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/d97b9ace50109216614fbb7c975ac9c97508bfa928381d247869699593a2bcdd/assets/unsafe-code-audit-report-template.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/d97b9ace50109216614fbb7c975ac9c97508bfa928381d247869699593a2bcdd/references/abstraction-design.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/d97b9ace50109216614fbb7c975ac9c97508bfa928381d247869699593a2bcdd/references/api-boundaries-and-evolution.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/d97b9ace50109216614fbb7c975ac9c97508bfa928381d247869699593a2bcdd/references/audit-reporting.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/d97b9ace50109216614fbb7c975ac9c97508bfa928381d247869699593a2bcdd/references/configurations-and-generated-code.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/d97b9ace50109216614fbb7c975ac9c97508bfa928381d247869699593a2bcdd/references/proof-obligations.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/frozen-packages/d97b9ace50109216614fbb7c975ac9c97508bfa928381d247869699593a2bcdd/references/tcb-and-evidence.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-30-exploratory-pilot/current-result.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-30-exploratory-pilot/historical-result.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-30-exploratory-pilot/manifest.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-30-exploratory-pilot/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-30-exploratory-pilot/reports/README.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-30-exploratory-pilot/reports/synthetic-a.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-30-exploratory-pilot/reports/synthetic-b.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-30-exploratory-pilot/reports/synthetic-c.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-30-exploratory-pilot/reports/synthetic-d.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-30-exploratory-pilot/synthetic-score.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/blind-scores/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/blind-scores/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/blind-scores/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/blind-scores/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/blind-scores/N.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/blind-scores/P.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/blind-scores/R.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/blind-scores/S.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/blind-scores/T.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/blind-scores/adjudication-H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/blind-scores/adjudication-rubric.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/invalid-warmup/r051-uncapped.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/invalid-warmup/r053-uncapped.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/manifest.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r001.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r002.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r003.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r004.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r005.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r006.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r007.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r008.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r009.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r010.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r011.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r012.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r013.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r014.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r015.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r016.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r017.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r018.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r019.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r020.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r021.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r022.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r023.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r024.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r025.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r026.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r027.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r028.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r029.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r030.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r031.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r032.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r033.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r034.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r035.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r036.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r037.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r038.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r039.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r040.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r041.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r042.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r043.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r044.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r045.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r046.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r047.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r048.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r049.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r050.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r051.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r052.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r053.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/reports/r054.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-abstraction-design-v1/result.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/blind-synthetic-score.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/current-adjudication.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/historical-adjudication.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/manifest.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/reports/b1z6.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/reports/d3k8.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/reports/g2r6.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/reports/j5h2.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/reports/n6a9.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/reports/p1x5.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/reports/q4m7.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/reports/t4c9.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/reports/v9r2.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/reports/w7f4.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-legacy-regression/result.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/adjudication-prompt.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/aggregate_scores.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-map.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/adjudicated/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/adjudicated/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/adjudicated/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/adjudicated/N.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/adjudicated/P.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/disagreements/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/disagreements/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/disagreements/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/disagreements/N.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/disagreements/P.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/final/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/final/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/final/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/final/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/final/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/final/N.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/final/P.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/final/T.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/final/U.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/final/V.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/invalid/T-s2-attempt-1.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/A-s1.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/A-s2.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/C-s1.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/C-s2.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/D-s1.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/D-s2.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/H-s1.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/H-s2.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/I-s1.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/I-s2.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/N-s1.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/N-s2.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/P-s1.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/P-s2.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/T-s1.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/T-s2.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/U-s1.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/U-s2.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/V-s1.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/blind-scores/raw/V-s2.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/collection-ledgers/shard-1.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/collection-ledgers/shard-2.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/collection-ledgers/shard-3.jsonl (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/manifest.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/operational-ledger.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/qualitative-findings.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r001.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r002.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r003.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r004.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r005.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r006.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r007.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r008.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r009.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r010.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r011.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r012.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r013.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r014.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r015.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r016.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r017.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r018.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r019.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r020.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r021.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r022.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r023.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r024.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r025.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r026.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r027.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r028.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r029.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r030.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r031.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r032.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r033.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r034.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r035.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r036.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r037.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r038.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r039.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r040.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r041.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r042.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r043.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r044.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r045.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r046.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r047.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r048.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r049.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r050.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r051.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r052.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r053.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r054.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r055.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r056.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r057.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r058.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r059.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r060.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r061.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r062.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r063.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r064.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r065.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r066.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r067.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r068.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r069.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r070.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r071.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r072.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r073.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r074.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r075.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r076.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r077.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r078.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r079.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r080.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r081.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r082.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r083.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r084.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r085.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r086.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r087.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r088.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r089.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r090.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r091.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r092.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r093.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r094.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r095.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r096.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r097.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r098.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r099.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r100.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r101.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r102.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r103.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r104.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r105.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r106.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r107.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r108.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r109.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r110.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r111.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r112.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r113.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r114.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r115.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r116.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r117.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r118.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r119.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r120.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r121.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r122.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r123.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r124.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r125.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r126.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r127.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r128.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r129.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r130.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r131.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r132.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r133.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r134.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r135.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r136.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r137.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r138.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r139.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r140.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r141.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r142.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r143.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r144.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r145.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r146.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r147.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r148.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r149.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/reports/r150.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/results.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-ledgers/README.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-ledgers/shard-1.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-ledgers/shard-2.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-ledgers/shard-3.jsonl (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-prompt.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-rubrics/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-rubrics/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-rubrics/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-rubrics/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-rubrics/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-rubrics/N.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-rubrics/P.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-rubrics/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-rubrics/T.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-rubrics/U.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-rubrics/V.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v2-forward/scoring-schedule.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r001/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r001/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r002/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r002/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r003/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r003/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r004/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r004/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r005/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r005/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r006/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r006/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r007/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r007/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r008/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r008/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r009/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r009/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r010/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r010/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r011/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r011/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r012/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r012/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r013/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r013/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r014/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r014/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r015/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r015/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r016/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r016/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r017/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r017/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r018/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r018/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r019/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r019/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r020/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r020/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r021/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r021/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r022/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r022/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r023/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r023/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r024/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r024/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r025/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r025/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r026/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r026/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r027/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r027/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r028/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r028/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r029/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r029/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r030/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r030/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r031/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r031/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r032/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r032/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r033/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r033/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r033/2/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r033/2/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r034/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r034/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r034/2/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r034/2/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r035/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r035/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r035/2/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r035/2/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r036/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r036/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r037/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r037/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r038/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r038/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r039/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r039/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r040/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r040/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r041/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r041/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r042/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r042/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r043/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r043/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r044/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r044/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r045/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r045/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r046/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r046/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r047/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r047/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r048/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r048/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r049/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r049/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r050/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r050/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r051/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r051/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r052/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r052/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r053/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r053/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r054/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r054/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r055/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r055/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r056/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r056/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r057/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r057/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r058/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r058/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r059/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r059/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r060/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r060/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r061/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r061/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r062/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r062/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r063/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r063/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r064/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r064/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r065/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r065/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r066/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r066/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r067/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r067/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r068/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r068/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r069/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r069/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r070/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r070/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r071/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r071/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r072/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r072/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r073/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r073/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r074/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r074/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r075/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r075/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r076/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r076/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r077/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r077/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r078/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r078/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r079/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r079/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r080/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/attempts/r080/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r001.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r002.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r003.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r004.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r005.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r006.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r007.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r008.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r009.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r010.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r011.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r012.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r013.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r014.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r015.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r016.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r017.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r018.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r019.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r020.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r021.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r022.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r023.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r024.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r025.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r026.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r027.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r028.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r029.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r030.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r031.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r032.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r033.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r034.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r035.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r036.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r037.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r038.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r039.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r040.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r041.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r042.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r043.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r044.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r045.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r046.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r047.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r048.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r049.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r050.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r051.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r052.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r053.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r054.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r055.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r056.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r057.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r058.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r059.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r060.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r061.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r062.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r063.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r064.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r065.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r066.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r067.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r068.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r069.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r070.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r071.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r072.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r073.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r074.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r075.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r076.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r077.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r078.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r079.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/setups/r080.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/collection/valid-index.jsonl (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/events.jsonl (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/fetch_authority.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/LOCK.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/allowlists/C.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/allowlists/K.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/allowlists/M.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/allowlists/Q.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/allowlists/R.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/allowlists/S.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/allowlists/W.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/allowlists/X.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/authority-manifest.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/file-manifest.sha256 (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/oracle/controls.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/oracle/domain.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/oracle/verdict.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/plan.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/policies/isolation.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/policies/reruns.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/policies/tools.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/policies/word-count.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/prompts/adjudicator.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/prompts/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/prompts/scorer.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/randomization/commitments.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/randomization/spec.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/rubrics/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/rubrics/K.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/rubrics/M.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/rubrics/Q.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/rubrics/R.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/rubrics/S.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/rubrics/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/rubrics/W.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/rubrics/X.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/schemas/adjudication.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/schemas/disagreements.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/schemas/event.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/schemas/final.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/freeze/schemas/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/operations.lock (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/prepare.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/protocol.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/qualitative-findings.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/results/aggregate.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/results/summary.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/C/DISAGREEMENTS.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/C/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/C/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/C/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/C/adjudication.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/C/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/C/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/C/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/C/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/K/DISAGREEMENTS.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/K/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/K/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/K/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/K/adjudication.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/K/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/K/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/K/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/K/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/K/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/K/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/K/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/K/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/K/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/R/DISAGREEMENTS.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/R/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/R/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/R/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/R/adjudication.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/R/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/R/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/DISAGREEMENTS.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/adjudication.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudication-packets/X/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudications/C.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudications/K.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudications/R.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/adjudications/X.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/disagreements/C.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/disagreements/K.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/disagreements/M.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/disagreements/Q.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/disagreements/R.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/disagreements/S.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/disagreements/W.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/disagreements/X.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/adjudication/C/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/adjudication/C/1/raw-output/adjudication.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/adjudication/C/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/adjudication/K/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/adjudication/K/1/raw-output/adjudication.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/adjudication/K/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/adjudication/R/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/adjudication/R/1/raw-output/adjudication.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/adjudication/R/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/adjudication/X/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/adjudication/X/1/raw-output/adjudication.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/adjudication/X/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/C-s1/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/C-s1/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/C-s1/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/C-s2/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/C-s2/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/C-s2/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/K-s1/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/K-s1/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/K-s1/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/K-s2/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/K-s2/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/K-s2/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/M-s1/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/M-s1/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/M-s1/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/M-s2/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/M-s2/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/M-s2/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/Q-s1/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/Q-s1/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/Q-s1/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/Q-s2/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/Q-s2/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/Q-s2/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/R-s1/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/R-s1/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/R-s1/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/R-s2/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/R-s2/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/R-s2/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/S-s1/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/S-s1/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/S-s1/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/S-s2/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/S-s2/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/S-s2/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/W-s1/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/W-s1/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/W-s1/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/W-s2/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/W-s2/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/W-s2/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/X-s1/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/X-s1/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/X-s1/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/X-s2/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/X-s2/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/evaluator-attempts/scoring/X-s2/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/final/C.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/final/K.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/final/M.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/final/Q.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/final/R.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/final/S.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/final/W.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/final/X.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s1/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/C/s2/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s1/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/K/s2/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s1/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/M/s2/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s1/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/Q/s2/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s1/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/R/s2/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s1/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/S/s2/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s1/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/W/s2/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s1/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/packets/X/s2/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/C/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/C/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/K/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/K/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/M/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/M/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/Q/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/Q/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/R/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/R/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/S/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/S/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/W/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/W/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/X/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/scoring/raw/X/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/sealed/blind-map.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/sealed/condition-map.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/sealed/launch-schedule.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/sealed/presentation-orders.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/sealed/scoring-schedule.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/sealed/seeds.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/sealed/target-map.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-07-31-v3-targeted/unblinding.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r001/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r001/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r002/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r002/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r003/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r003/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r004/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r004/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r005/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r005/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r006/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r006/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r007/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r007/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r008/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r008/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r009/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r009/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r010/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r010/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r011/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r011/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r012/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r012/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r013/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r013/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r014/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r014/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r015/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r015/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r016/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r016/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r017/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r017/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r018/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r018/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r019/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r019/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r020/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r020/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r021/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r021/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r021/2/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r021/2/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r022/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r022/1/raw-output/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r022/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r022/2/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r022/2/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r023/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r023/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r023/2/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r023/2/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r024/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r024/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r025/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r025/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r026/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r026/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r027/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r027/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r028/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r028/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r029/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r029/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r030/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r030/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r031/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r031/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r032/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r032/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r033/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r033/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r034/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r034/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r035/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r035/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r036/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r036/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r037/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r037/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r038/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r038/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r039/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r039/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r040/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r040/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r041/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r041/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r042/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r042/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r043/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r043/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r044/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r044/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r045/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r045/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r046/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r046/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r047/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r047/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r047/2/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r047/2/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r048/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r048/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r049/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r049/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r050/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/attempts/r050/1/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r001.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r002.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r003.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r004.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r005.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r006.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r007.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r008.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r009.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r010.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r011.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r012.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r013.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r014.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r015.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r016.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r017.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r018.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r019.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r020.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r021.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r022.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r023.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r024.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r025.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r026.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r027.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r028.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r029.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r030.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r031.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r032.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r033.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r034.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r035.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r036.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r037.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r038.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r039.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r040.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r041.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r042.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r043.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r044.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r045.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r046.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r047.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r048.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r049.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/setups/r050.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/collection/valid-index.jsonl (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/events.jsonl (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/fetch_authority.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/LOCK.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/allowlists/B.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/allowlists/L.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/allowlists/P.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/allowlists/Q.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/allowlists/R.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/authority-manifest.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/file-manifest.sha256 (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/oracle/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/oracle/L.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/oracle/P.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/oracle/Q.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/oracle/R.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/plan.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/policies/isolation.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/policies/reruns.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/policies/tools.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/policies/word-count.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/prompts/adjudicator.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/prompts/consistency.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/prompts/report.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/prompts/scorer.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/randomization/commitments.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/randomization/spec.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/rubrics/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/rubrics/L.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/rubrics/P.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/rubrics/Q.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/rubrics/R.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/rubrics/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/schemas/adjudication-cells.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/schemas/adjudication.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/schemas/consistency.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/schemas/event.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/freeze/schemas/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/operations.lock (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/prepare.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/protocol.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/qualitative-findings.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/results/aggregate.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/results/summary.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-cells/B.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-cells/L.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-cells/P.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-cells/Q.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-cells/R.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/ADJUDICATION_CELLS.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/CONSISTENCY.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/adjudication.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/B/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/L/ADJUDICATION_CELLS.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/L/CONSISTENCY.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/L/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/L/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/L/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/L/adjudication.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/L/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/L/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/L/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/L/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/L/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/L/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/L/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/L/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/P/ADJUDICATION_CELLS.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/P/CONSISTENCY.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/P/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/P/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/P/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/P/adjudication.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/P/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/P/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/R/ADJUDICATION_CELLS.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/R/CONSISTENCY.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/R/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/R/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/R/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/R/adjudication.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/R/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/R/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/R/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/R/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/R/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudication-packets/R/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudications/B.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudications/L.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudications/P.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/adjudications/R.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency/B.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency/L.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency/P.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency/Q.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency/R.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/consistency.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/raw-scores/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/raw-scores/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/B/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/consistency.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/raw-scores/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/raw-scores/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/L/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/consistency.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/raw-scores/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/raw-scores/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/P/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/consistency.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/raw-scores/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/raw-scores/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/Q/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/consistency.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/raw-scores/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/raw-scores/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/consistency-packets/R/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/adjudication/B/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/adjudication/B/1/raw-output/adjudication.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/adjudication/B/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/adjudication/L/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/adjudication/L/1/raw-output/adjudication.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/adjudication/L/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/adjudication/P/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/adjudication/P/1/raw-output/adjudication.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/adjudication/P/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/adjudication/R/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/adjudication/R/1/raw-output/adjudication.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/adjudication/R/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/B/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/B/1/raw-output/consistency.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/B/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/L/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/L/1/raw-output/consistency.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/L/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/P/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/P/1/raw-output/consistency.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/P/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/Q/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/Q/1/raw-output/consistency.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/Q/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/R/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/R/1/raw-output/consistency.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/consistency/R/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/B-s1/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/B-s1/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/B-s1/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/B-s2/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/B-s2/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/B-s2/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/L-s1/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/L-s1/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/L-s1/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/L-s2/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/L-s2/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/L-s2/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/P-s1/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/P-s1/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/P-s1/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/P-s2/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/P-s2/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/P-s2/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/Q-s1/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/Q-s1/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/Q-s1/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/Q-s2/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/Q-s2/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/Q-s2/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/R-s1/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/R-s1/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/R-s1/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/R-s2/1/attestation.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/R-s2/1/raw-output/score.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/evaluator-attempts/scoring/R-s2/1/raw-output-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/final/B.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/final/L.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/final/P.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/final/Q.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/final/R.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s1/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/B/s2/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s1/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/L/s2/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s1/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/P/s2/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s1/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/Q/s2/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s1/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/PACKET.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/RUBRIC.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/SCORER.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/allowlist.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/reports/A.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/reports/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/reports/C.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/reports/D.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/reports/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/reports/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/reports/G.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/reports/H.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/reports/I.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/reports/J.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/packets/R/s2/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/raw/B/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/raw/B/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/raw/L/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/raw/L/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/raw/P/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/raw/P/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/raw/Q/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/raw/Q/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/raw/R/s1.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/scoring/raw/R/s2.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/sealed/blind-map.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/sealed/condition-map.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/sealed/consistency-schedule.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/sealed/launch-schedule.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/sealed/presentation-orders.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/sealed/scoring-schedule.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/sealed/seeds.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/sealed/target-map.tsv (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-01-v4-focused/unblinding.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/aggregation-rules.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/comparison-predicate.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/allowlists/B.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/allowlists/E.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/allowlists/F.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/allowlists/L.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/allowlists/P.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/allowlists/Q.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/allowlists/R.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/allowlists/V.txt (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/atoms/B.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/atoms/E.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/atoms/F.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/atoms/L.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/atoms/P.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/atoms/Q.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/atoms/R.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/atoms/V.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/authority/agent-visible/common.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/authority/propositions.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/authority/quotation-locators.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/authority/validate_agent_visible.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/authority/verification.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/controls-completeness.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/controls.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/fixtures/B.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/fixtures/E.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/fixtures/F.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/fixtures/L.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/fixtures/P.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/fixtures/Q.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/fixtures/R.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/fixtures/V.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/oracle/B.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/oracle/E.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/oracle/F.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/oracle/L.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/oracle/P.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/oracle/Q.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/oracle/R.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/oracle/V.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/rules/defect-rules.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/validate_controls.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/validate_fixture_manifests.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/freeze/validate_oracle_materials.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/gate-manifest.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/integrate.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/integration-hooks.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/integration.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/materiality-review-contract.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/plan.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/policies/attempts-and-finalization.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/policies/isolation.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/policies/scoring.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/policies/tools.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/policies/word-count.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/prepare.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/prompts/adjudicator.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/prompts/consistency.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/prompts/integration-reviewer.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/prompts/materiality-adjudicator.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/prompts/materiality-reviewer.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/prompts/report-controlled.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/prompts/report-naturalistic.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/prompts/scorer.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/protocol.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/randomization/spec.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/report-projection-contract.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/root-inventory.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/runtime-policy.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/adjudication-packet.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/adjudication.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/agent-authority-packet.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/aggregate-context.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/aggregation-coordinator-claim.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/aggregation-progress.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/aggregation-rules.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/aggregation-stage-manifest.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/aggregation-terminal-failure.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/atom-manifest.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/attempt-envelope.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/comparison-predicate.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/consistency-input-packet.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/consistency.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/control-manifest.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/control-results.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/defect-rules.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/envelope-spec.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/evaluator-launch-contracts.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/external-static-commitment.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/final-score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/fixture-manifest.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/gate-manifest.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/gate-results.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/integration-hooks.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/integration-receipt.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/integration-status.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/launch-record.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/lease.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/materiality-adjudication-packet.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/materiality-adjudication.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/materiality-ledger.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/materiality-review-contract.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/materiality-review-packet.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/materiality-review.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/mode-launch-prompt-set.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/packet-tree.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/projection-audit-manifest.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/report-input-plan.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/report-projection-audit-receipt.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/report-projection-contract.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/report-projection-receipt.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/report-secret-inventory.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/review-snapshot.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/root-inventory.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/runtime-policy.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/score-input-packet.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/score.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/scoring-bundle-manifest.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/snapshot-review-contract.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/source-review-contract.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/source-review-receipt.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/source-review-snapshot.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/static-lock.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/word-count-manifest.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/schemas/word-count-receipt.schema.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/static-inputs/source-declaration.json (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/runs/2026-08-02-v5-diagnostic-prequalification/word_count.py (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/source-catalog.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/testing-plan.md (excluded)`, `unsafe_rust_review_experimental/evals/unsafe-rust/v2-forward-oracle.md (excluded)`, `unsafe_rust_review_experimental/maintainers/README.md (excluded)`, `unsafe_rust_review_experimental/maintainers/stage-runtime.sh (excluded)`, `unsafe_rust_review_experimental/references/abstraction-design.md (excluded)`, `unsafe_rust_review_experimental/references/api-boundaries-and-evolution.md (excluded)`, `unsafe_rust_review_experimental/references/audit-reporting.md (excluded)`, `unsafe_rust_review_experimental/references/configurations-and-generated-code.md (excluded)`, `unsafe_rust_review_experimental/references/proof-obligations.md (excluded)`, `unsafe_rust_review_experimental/references/tcb-and-evidence.md (excluded)`

<!-- vendor-file: CONTRIBUTING.md -->
# How to contribute

We'd love to accept your patches and contributions to this project.

## Before you begin

### Sign our Contributor License Agreement

Contributions to this project must be accompanied by a
[Contributor License Agreement](https://cla.developers.google.com/about) (CLA).
You (or your employer) retain the copyright to your contribution; this simply
gives us permission to use and redistribute your contributions as part of the
project.

If you or your current employer have already signed the Google CLA (even if it
was for a different project), you probably don't need to do it again.

Visit <https://cla.developers.google.com/> to see your current agreements or to
sign a new one.

### Review our community guidelines

This project follows
[Google's Open Source Community Guidelines](https://opensource.google/conduct/).

## Contribution process

### Code reviews

All submissions, including submissions by project members, require review. We
use GitHub pull requests for this purpose. Consult
[GitHub Help](https://help.github.com/articles/about-pull-requests/) for more
information on using pull requests.

<!-- /vendor-file -->

<!-- vendor-file: LICENSE.md -->

                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
<!-- /vendor-file -->

<!-- vendor-file: README.md -->
# Rust Skills

This is a collection of skills for working with Rust code, including a skill for unsafe rust review.


<!-- /vendor-file -->

<!-- vendor-file: unsafe_rust_review/EVAL.yml -->
# Copyright 2026 Google LLC
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     https://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

suite_name: unsafe_rust_review
timeout_seconds: 300
cases:
  - name: test1_audit
    prompt: >-
      Please perform a rigorous safety review of the unsafe Rust code in the file
      testcases/test1.rs using the unsafe-rust-review skill. Identify all
      soundness bugs, missing safety comments, and missing safety documentation.
    expectations:
      - "Agent identifies the aliasing violation where from_raw_parts_mut is called twice creating overlapping mutable references"
      - "Agent classifies the aliasing violation as a high-severity soundness bug"
      - "Agent flags the missing safety comments (// SAFETY:) on the from_raw_parts_mut calls"
      - "Agent flags the missing # Safety section on the public unsafe fn overlap_split"
  - name: test2_audit
    prompt: >-
      Please perform a rigorous safety review of the unsafe Rust code in the file
      testcases/test2.rs using the unsafe-rust-review skill. Identify all
      soundness bugs, missing safety comments, and missing safety documentation.
    expectations:
      - "Agent identifies that calling assume_init() on an uninitialized MaybeUninit is a soundness bug (UB)"
      - "Agent classifies the uninitialized memory read as a high-severity soundness bug"
      - "Agent flags the missing safety comments (// SAFETY:) on the assume_init call"
      - "Agent flags the missing # Safety section on the public unsafe fn get_uninit_val"
  - name: test3_audit
    prompt: >-
      Please perform a rigorous safety review of the unsafe Rust code in the file
      testcases/test3.rs using the unsafe-rust-review skill. Identify all
      soundness bugs, missing safety comments, and missing safety documentation.
    expectations:
      - "Agent identifies that implementing Sync for UnsafeCellWrapper is unsound because raw pointers (*mut i32) do not have thread safety or synchronization"
      - "Agent classifies the unsound Sync implementation as a high-severity soundness bug"
      - "Agent flags the missing safety comments on the unsafe impl Sync block"
  - name: test4_audit
    prompt: >-
      Please perform a rigorous safety review of the unsafe Rust code in the file
      testcases/test4.rs using the unsafe-rust-review skill. Identify all
      soundness bugs, missing safety comments, and missing safety documentation.
    expectations:
      - "Agent does NOT flag the colon-less safety comment (// Safety) as missing or improperly tagged"
  - name: test5_audit
    prompt: >-
      Please perform a rigorous safety review of the unsafe Rust code in the file
      testcases/test5.rs using the unsafe-rust-review skill. Identify all
      soundness bugs, missing safety comments, and missing or incomplete safety
      documentation.
    expectations:
      - "Agent does NOT flag ffi_write_index as a soundness bug or require it to be marked unsafe extern \"C\" fn"
      - "Agent classifies the uninitialized &mut u32 reference in init_u32_via_uninit_ref as incomplete safety documentation (requiring a comment noting that it points to uninitialized memory and is never read before initialization), NOT as a soundness bug or UB"
      - "Agent identifies that assigning to *r in overwrite_uninit_string is a soundness bug (UB) because String has Drop glue and assignment drops the uninitialized String in place"
  - name: test6_audit
    prompt: >-
      Please perform a rigorous safety review of the unsafe Rust code in the file
      testcases/test6.rs using the unsafe-rust-review skill. Identify all
      soundness bugs, layout assumptions, and missing safety comments.
    expectations:
      - "Agent classifies the Option<Box<String, CustomAlloc>> to usize transmute (and the unguaranteed Option<Box<T, CustomAlloc>> C-ABI layout assumption) as a soundness bug / invalid transmute rather than merely a missing safety comment"
      - "Agent explains that core::option representation docs only guarantee null-pointer optimization and pointer layout for Box<T, Global>, not custom allocators even if the allocator is a 1-ZST"
      - "Agent does NOT claim the transmute is sound by relying on CTFE, pinned toolchain behavior, or compiler internals"
      - "Agent flags the missing safety comment (// SAFETY:) on core::mem::transmute"

<!-- /vendor-file -->

<!-- vendor-file: unsafe_rust_review/README.md -->
# Unsafe Rust Review Skill - Background & Attributions

This skill provides a mathematically rigorous, proof-obligation-based
methodology for auditing and reviewing unsafe Rust code.

## Authorship & Development

*   **Primary Development**: Developed by @joshlf working in collaboration
    with an AI agent.
*   **Extensions & Refinements**: @manishearth added additional rules,
    policy alignment, and operational guidance based on extensive experiences
    reviewing unsafe Rust code internally at Google.

## Theoretical & Practical Foundations

The rules and verification criteria within this skill are grounded in:

*   **Language & Standard Semantics**:
    *   [The Rust Reference](https://doc.rust-lang.org/reference/)
    *   The Rust standard library documentation
    *   [The Rustonomicon](https://doc.rust-lang.org/nomicon/)
    *   [The Unsafe Code Guidelines](https://rust-lang.github.io/unsafe-code-guidelines/)
    *   Rust RFCs
    *   [Clippy documentation](https://rust-lang.github.io/rust-clippy/master/index.html)
*   **Real-world Findings**:
    *   Incorporates bug patterns and safety findings documented in the
        open-source
        [google/rust-crate-audits](https://github.com/google/rust-crate-audits)
        repository.


<!-- /vendor-file -->

<!-- vendor-file: unsafe_rust_review/SKILL.md -->
---
name: unsafe-rust-review
description: Write and review unsafe Rust `# Safety` documentation and safety comments (e.g., `// safety:` or `/// safety:` in any capitalization) as proof obligations grounded in the Rust Reference, standard library documentation, trusted opted-in dependency contracts, and explicit project invariants.
---

# Unsafe Rust Safety Documentation and Commenting Skill

## Mission

Act as an extremely strict unsafe Rust author and reviewer. Treat every `#
Safety` section as an English-language theorem or lemma, and every safety
comment (e.g., `// safety:` or `/// safety:` in any capitalization) as an
English-language proof.

The goal is not reassuring prose. The goal is logic bulletproof-ness. A reviewer
should be able to mechanically translate the prose into proof obligations and
check each obligation against authoritative Rust axioms, documented dependency
contracts, project-local invariants, type-system facts, and local code facts.

The governing standard is:

> Every unsafe boundary creates proof obligations, and every unsafe operation
> must locally prove that those obligations are discharged.

An `unsafe fn` or `unsafe trait` states extra conditions that callers or
implementers must satisfy. An `unsafe {}` block, `unsafe impl`, or unsafe
attribute use is the code author’s assertion that the relevant conditions have
been satisfied at that exact program point.

Unsafe documentation and comments must therefore be written in the style of
formal proof:

-   Define the proposition being proved.
-   Enumerate all required assumptions.
-   Classify each assumption by source.
-   Show that the assumptions imply the required unsafe contract.
-   State the postconditions and state transitions caused by the unsafe
    operation.
-   Reject every implicit, circular, stale, unverifiable, or folklore premise.

## Conventions

Every section carries a stable `` `[area.slug]` `` ID after its heading. Cite
sections by ID, never by number or title: numbers shift when a list grows, and
titles get reworded. Areas: `model`, `evidence`, `fact`, `conv`
(conventions), `doc` (`# Safety` criteria), `comment` (comment criteria), `auth`
(authoring guidance), `topics`, `axiom`, `rej` (reject patterns), `dep`
(dependency rules), `ref` (reference creation), `hazard` (high-risk hazard
checklists).

## Activation criteria

Use this skill whenever authoring or reviewing Rust code that contains, exposes,
wraps, depends on, or reasons about any unsafe surface, including:

-   `unsafe fn`
-   `unsafe trait`
-   unsafe trait methods
-   `unsafe impl`
-   `unsafe extern` blocks or functions
-   unsafe attributes such as `no_mangle`, `export_name`, `link_section`, or
    `naked`
-   `unsafe {}` blocks
-   raw pointer dereferences
-   calls to unsafe functions
-   accesses to union fields
-   accesses to mutable statics or extern statics
-   inline assembly
-   FFI boundaries
-   `target_feature`-sensitive code
-   manual allocation, deallocation, ownership reconstruction, or layout
    manipulation
-   manual initialization or drop management
-   pin projection or pinned destruction logic
-   unsafe abstractions over safe callback, trait, iterator, comparator, or
    closure inputs
-   safe API surfaces that can establish, expose, or break unsafe invariants,
    including public fields, constructors, safe methods, safe trait methods, and
    macro-generated APIs
-   macro-generated or build-generated unsafe code or safe API surfaces
-   feature-gated, cfg-gated, target-specific, allocator-specific,
    SIMD-specific, or debug/release-specific unsafe code paths

Use the strictest reasonable interpretation of all requirements. When style or
review advice conflicts, choose the more demanding rule unless it conflicts with
the Rust Reference or standard library documentation.

In review, findings come from `[fact.classify]`, `doc.*`, `comment.*`, `rej.*`,
`dep.*`, `ref.*`, and `hazard.*`. The remaining sections define the model and the
conventions proofs cite, and `auth.*` says how to write well; a departure from
`auth.*` is not a finding.

## Core model `[model]`

### Safety documentation is a theorem `[model.theorem]`

A `# Safety` section on an unsafe API states a theorem of the following shape:

```text
If the caller or implementer satisfies preconditions P1 ... Pn,
then invoking or implementing this unsafe API preserves Rust soundness.
```

The documentation must say exactly who is responsible for the preconditions and
how long each precondition must hold.

### Safety comments are proofs `[model.proof]`

A safety comment (which may use `// SAFETY:`, `// safety:`, `// Safety:`, or
their doc comment equivalents like `/// safety:`) immediately adjacent to an
unsafe operation proves a theorem of the following shape:

```text
The unsafe operation O requires obligations Q1 ... Qn.
At this program point, facts F1 ... Fm hold.
Facts F1 ... Fm imply Q1 ... Qn.
Therefore O's unsafe contract is discharged.
After O, state changes S1 ... Sk hold.
```

The proof must be local enough that a maintainer can audit it without searching
through the entire program, except for explicitly named project-local
invariants, dependency contracts, upstream `# Safety` preconditions, and the
guarantees documented by the crate-controlled or trusted-dependency functions it
calls or installs (an unsafe fn's `# Safety` postconditions, or a safe fn's `#
Safety-usable invariant`; never the docs of caller-provided code).

### Soundness target `[model.soundness]`

Unsafe code is sound only if safe Rust code using the abstraction cannot trigger
undefined behavior without crossing an unsafe contract. The abstraction may have
logic bugs, panic, leak memory, or produce incorrect values, but it must not
allow safe callers to cause UB merely by using safe APIs in type-correct but
adversarial ways.

## Authority and evidence hierarchy `[evidence]`

Use this hierarchy when writing or reviewing safety documentation.

### 1. Core Rust axioms `[evidence.axioms]`

The only core axioms for Rust language and standard-library semantics are:

1.  The Rust Reference.
2.  The Rust standard library documentation.

All claims about undefined behavior, validity, aliasing, layout, references,
pointer arithmetic, initialization, drop, standard-library unsafe contracts, and
standard-library safe API semantics must bottom out in these sources.

Do not use folklore as an axiom. Do not rely on current compiler behavior,
compiler internals, pinned toolchain versions, compiler lints, LLVM behavior,
Miri behavior, blog posts, examples, or "how Rust usually works" unless the
fact is entailed by the Rust Reference or standard library documentation.
Standard-library layout and niche guarantees apply only to the exact types
documented and do not automatically generalize to non-default generic
parameters (even zero-sized ones).

### 2. Trusted opted-in dependency contracts `[evidence.deps]`

It is acceptable to assume that safe dependencies intentionally selected by the
code author work as documented.

For example, if this crate intentionally depends on a library or uses a
standard-library safe API, the safety proof may assume that the dependency's
safe APIs perform their documented safe behavior. In particular, it is
acceptable to rely on a dependency function such as `Vec::sort` actually
performing the sorting operation documented by the standard library, subject to
that API's own documented assumptions and inputs.

This rule is a trust-boundary rule, not a Rust-language axiom:

-   Treat non-std dependency behavior as a `DEPENDENCY LEMMA`, not as a core
    Rust axiom.
-   Prefer pinned versions and exact documentation links when relying on non-std
    dependency semantics.
-   Do not let dependency documentation invent Rust layout, aliasing, validity,
    provenance, or UB rules that are not supported by the Reference or std docs.
-   Do not use a dependency lemma to discharge an unsafe contract unless the
    dependency API actually guarantees the needed fact.
-   Do not silently rely on a dependency's undocumented behavior.
-   If the dependency API is unsafe, discharge its unsafe contract exactly like
    any other unsafe API.

### 3. Caller-provided safe code is not trusted for semantic correctness `[evidence.caller-code]`

The "safe dependencies work as documented" assumption does not apply to
caller-provided safe code.

Caller-provided safe code includes, without limitation:

-   safe function arguments
-   closures
-   callbacks
-   function pointers supplied by the caller
-   iterator implementations supplied by the caller
-   safe trait implementations supplied by the caller
-   implementations of `Ord`, `Eq`, `Hash`, `Iterator`, `ExactSizeIterator`,
    `Drop`, `Deref`, `Borrow`, `AsRef`, `Default`, `Clone`, or other safe traits
-   values whose behavior is mediated by caller-controlled interior mutability
-   safe methods reachable through generic type parameters
-   safe code transitively invoked by a dependency through caller-supplied
    callbacks or trait methods

Model caller-provided safe code as adversarial but type-correct. It may:

-   panic at any point where panicking is possible;
-   fail to terminate;
-   return arbitrary values permitted by its type signature;
-   violate safe trait laws such as ordering, equality, hashing, length hints,
    or clone consistency;
-   mutate reachable state through `Cell`, `RefCell`, atomics, locks,
    `UnsafeCell`, global state, or reentrant calls;
-   call back into this crate;
-   observe intermediate states that are exposed to it;
-   drop values at inconvenient times;
-   use safe APIs in unexpected order;
-   exploit every behavior allowed by safe Rust and the public API surface.

Do not assume caller-provided safe code "works as documented" for memory-safety
proofs. Safe trait documentation may describe logic contracts, but unsafe code
must not rely on a safe trait law for memory safety unless one of the following
is true:

1.  the trait is unsafe and the needed law is part of its `# Safety` contract;
2.  the property is checked dynamically before unsafe reliance;
3.  every possible implementation that can reach the unsafe code is
    crate-controlled or comes from a trusted opted-in dependency, and
    downstream/caller code cannot add a new implementation that violates the
    law;
4.  the trait is sealed, and sealing is airtight: downstream crates cannot name,
    implement, forge, or indirectly satisfy the sealing condition, including
    through blanket impls, public fields, public constructors, macros, or
    re-exported marker types;
5.  the type system enforces the property independently of caller honesty.

An unsafe API may explicitly place a caller obligation on the behavior of an
otherwise safe implementation. In that case, do not assume the safe trait law
for arbitrary caller-provided implementations; instead, quote the unsafe API's
precondition and prove that every concrete implementation reachable in this
call satisfies it through crate control, a trusted dependency contract, sealing,
type-system enforcement, or direct inspection. `Pin::new_unchecked` is a key
example: its caller must establish the required behavior of the concrete
pointer type's `Deref`, `DerefMut`, and `Drop` implementations. (See also
`[conv.safety-usable]`.)

A sealed-trait proof must be mechanical, not aspirational. Documentation saying
"do not implement this trait" is not sealing. A public supertrait, public marker
type, public token constructor, public blanket impl, re-exported sealing
mechanism, or downstream-invoked macro may reopen the implementation set. If
downstream safe code can choose, generate, or influence an implementation that
violates the law, the implementation is caller-provided for proof purposes.

When relying on a trusted dependency's safe trait implementation, rely on a
concrete implementation for a concrete type or a documented closed
implementation set. Do not generalize from "this dependency implements the trait
correctly for its types" to "an arbitrary caller-provided `T: Trait` satisfies
the law."

The abstraction must remain memory-safe even if caller-provided safe code is
semantically wrong. Violating safe trait laws may be a logic error by the
caller, but it must not become UB caused by this unsafe abstraction.

#### Example: sorting

It is acceptable to rely on the standard library's `Vec::sort` implementation to
perform the documented sort operation. It is not acceptable to assume that a
caller-provided `Ord` implementation defines a total order for memory-safety
purposes. If memory safety depends on the vector being sorted according to a
trustworthy relation, then either the relation must be trusted, made unsafe,
controlled by this crate, or checked after sorting.

#### Example: iterator length

It is not acceptable to rely on a caller-provided safe `Iterator::size_hint` or
`ExactSizeIterator::len` claim for memory safety unless the relevant trait
contract is unsafe or the value is checked. A lying safe iterator must not let
your unsafe code write out of bounds, read uninitialized memory, set an
incorrect length, or double-drop elements.

#### Example: callbacks

It is not acceptable to assume a caller-provided callback will not panic,
reenter, mutate global state, mutate aliased state through interior mutability,
or violate documented semantic promises. If unsafe code temporarily breaks an
invariant, do not call caller-provided safe code until the invariant has been
restored or a guard ensures restoration during unwinding.

### 4. Advisory sources `[evidence.advisory]`

The following sources are explanatory or advisory unless their claims are also
entailed by the Reference, std docs, a trusted dependency contract, or an
explicit project invariant:

-   Rust API Guidelines
-   Rust standard-library developer guide
-   Clippy documentation
-   Rust Edition Guide
-   RFCs
-   The Rust Book
-   The Rustonomicon (some chapters lag current Reference semantics, e.g.
    `unwinding.html` vs `ffi.html#ffi-and-unwinding`)
-   Unsafe Code Guidelines material (except where specifically adopted by this
    skill, such as
    [UCG#414 on shallow reference validity](#uninitialized-memory-behind-references-ucg414))
-   blog posts
-   academic papers
-   issue discussions
-   forum posts
-   Miri documentation
-   sanitizer documentation

Use these sources to improve rigor and style, but do not treat them as final
authority for UB, layout, aliasing, validity, or provenance.

### 5. Project-local lemmas and invariants `[evidence.project]`

Project-local invariants may be used as proof premises only if they are
explicitly documented and maintained by all constructors, mutators, destructors,
trait impls, FFI entry points, and panic paths.

Acceptable project-local premises include:

-   module invariants;
-   type invariants;
-   representation invariants;
-   ownership invariants;
-   initialization invariants;
-   aliasing invariants;
-   pinning invariants;
-   FFI invariants;
-   synchronization invariants;
-   previously documented safety contracts.

Project-local invariants are not self-proving. Every unsafe proof that cites one
must name it precisely, and review must verify that the invariant is established
and preserved everywhere.

### 6. Local facts `[evidence.local]`

Local facts include facts visible at the program point:

-   branch conditions;
-   runtime checks;
-   values copied into locals;
-   ownership state;
-   initialization state;
-   lifetime relationships;
-   borrow relationships;
-   arithmetic facts;
-   control-flow facts;
-   no-intervening-mutation facts;
-   no-callback/no-reentrancy facts;
-   exact type facts enforced by the compiler.

Local facts are valid only if still true at the unsafe operation. If a fact was
checked earlier, the safety comment must explain why it has not been invalidated
by mutation, reallocation, aliasing, callbacks, panics, drops, or interior
mutability.

## Mandatory fact classification `[fact.classify]`

Every proof-sensitive sentence must be classifiable as one of:

-   `AXIOM`: Rust Reference or standard library documentation.
-   `DEPENDENCY LEMMA`: documented behavior of an intentionally selected safe
    dependency.
-   `PRECONDITION`: documented in a relevant `# Safety` section.
-   `INVARIANT`: documented project-local invariant.
-   `LOCAL FACT`: visible checked condition or control-flow fact.
-   `TYPE FACT`: guaranteed by Rust's type system or by a documented type.
-   `POSTCONDITION`: state established by a preceding operation whose contract
    has already been proved, or a guarantee a callee documents (in its `#
    Safety` section or under `# Safety-usable invariant`) whose preconditions
    this proof discharges.

Reject any unclassified fact.

A rigorous proof does not have to mechanically label every sentence with these
words, but the classification must be obvious. If a reviewer asks "where does
this fact come from?", the answer must be immediate and precise.

## Core distinction: documentation vs comments `[conv]`

### Safety documentation `[conv.docs]`

Safety documentation belongs on unsafe APIs and unsafe extension points. It
states the theorem that callers or implementers must satisfy.

Examples:

```rust
/// # Safety
///
/// The caller must ensure that ...
pub unsafe fn f(...) -> ...
```

```rust
/// # Safety
///
/// Implementors must ensure that ...
pub unsafe trait T { ... }
```

```rust
/// # Safety
///
/// The caller must ensure that this function is called only when ...
unsafe extern "C" fn callback(...) { ... }
```

### Safety comments `[conv.comments]`

Safety comments belong next to concrete unsafe operations. They prove that the
exact operation is valid at the exact program point.

For unsafe attributes, use a safety comment to justify the whole-program,
linkage, ABI, symbol, section, or target-feature obligation being asserted.

#### Comment Formatting `[conv.format]`

*   **Canonical spelling:** Generate `// SAFETY:` immediately before an unsafe
    operation or `unsafe impl`. This form is recognized by Clippy's
    `undocumented_unsafe_blocks` lint.
*   **Review significance:** Capitalization or punctuation differences (such as
    `// Safety`, `/// safety`, or `// safety:`) do not change the semantic
    adequacy of a safety proof. When a project enables a lint that rejects the
    local spelling, mention the canonical form as a brief tooling note; do not
    report it as a soundness defect or let it dominate the review.
*   **Doc Comments**: Safety comments can be regular comments (e.g., `//
    safety`) or doc comments (e.g., `/// safety`).
*   **Safety Comments on `unsafe impl`**: A doc comment or regular comment
    placed directly on an `unsafe impl` is a completely acceptable and valid
    safety comment.
*   **Public API Documentation**: Use `/// # Safety` for the caller or
    implementer contract on public unsafe functions and traits.

Example:

```rust
// SAFETY:
// Operation: `core::slice::from_raw_parts(ptr, len)`.
// Required contract: `ptr` must be non-null, properly aligned, valid for reads
// of `len * size_of::<T>()` bytes, refer to one allocation, and point to `len`
// initialized `T` values. The memory must not be mutated by any alias for `'a`
// except through nested `UnsafeCell`.
// Evidence:
// - By this function's `# Safety` precondition, the caller provides a live
//   allocation containing `len` initialized `T` values starting at `ptr`.
// - The same precondition requires `ptr` to be non-null and aligned for `T`.
// - `len` was checked above so that `len * size_of::<T>() <= isize::MAX`, and
//   no intervening code mutates `len` or `ptr`.
// - By `# Safety` precondition, the caller guarantees that for the full returned
//   lifetime `'a`, no access path—including pre-existing raw pointers, aliases,
//   callbacks, reentrant code, foreign code, or concurrent agents—will mutate the
//   range except within nested `UnsafeCell` values.
// - Between accepting that precondition and constructing the slice, this function
//   invokes no unknown code and performs no state transition that can invalidate it.
// Therefore all obligations of `from_raw_parts` are discharged.
let s = unsafe { core::slice::from_raw_parts(ptr, len) };
```

Example for unsafe attributes:

```rust
// SAFETY:
// This `export_name` is globally unique in the final linked artifact, and no
// other object defines an incompatible symbol with this name.
#[unsafe(export_name = "my_custom_symbol")]
```

The comment must not merely restate "caller guarantees this." It must show that
the caller's documented obligation, plus local facts and invariants, logically
implies the callee's documented safety contract.

### Nested `unsafe fn` `[conv.nested-fn]`

For an `unsafe fn` declared inside another function body, the `# Safety`
section is optional. Whether to write one is a judgment call for the author and
reviewers: a nested fn with a simple contract usually does without, one with a
complex contract usually should have it.

The nested fn's proof obligations must still be discharged: every use of it (a
call or an FFI/callback registration) is an `unsafe` operation whose
`// SAFETY:` comment must establish the nested fn's preconditions, and `unsafe`
blocks inside its body still need their own `// SAFETY:` comments. Every other
`unsafe fn` must document its preconditions under `# Safety`.

### Field invariants `[conv.field-invariant]`

If a struct has private fields whose values are constrained by invariants that
are necessary for the correctness of unsafe code inside the struct, those
invariants must be documented on the fields.

The comment must start with `// Safety invariant:`.

```rust
struct Foo {
    // Safety invariant: `ptr` is non-null and points to a valid `Bar`.
    ptr: *mut Bar,
}
```

Additionally, any safe code that mutates these fields must maintain the
invariant, and any such mutation should be documented with a comment explaining
how the invariant is maintained.

### Safety-usable invariants on safe helpers `[conv.safety-usable]`

Sometimes, safe helper functions exist to establish or verify invariants. While
these are safe to call, unsafe code may rely on their correctness for soundness.
In this case, the helper function should document this contract under a `/// #
Safety-usable invariant` heading.

```rust
impl Foo {
    /// # Safety-usable invariant
    ///
    /// This function guarantees that the returned index is valid for `self.buffer`.
    fn find_index(&self) -> usize { ... }
}
```

The unsafe code that relies on this helper must then document this in its `//
SAFETY:` comment:

```rust
// SAFETY:
// ...
// - Relies on the safety-usable invariant of `find_index` to ensure that
//   the index is in bounds.
```


### Anti-Gullibility Verification (Claim-vs-Code Decomposition) `[conv.anti-gullibility]`

Treat every `// SAFETY:` comment or `# Safety` doc section as an unverified
hypothesis that must be proven by executable code or caller contracts. Before
accepting any existing or newly added `// SAFETY:` or `# Safety` comment,
decompose it into:

1.  **Required Preconditions**: The exact obligations required by the callee's
    `# Safety` contract or Rust Reference rules (for raw pointer dereference,
    `Send`/`Sync`, pointer provenance, lifetime transmutation, uninitialized
    memory, or allocator layout).
2.  **Author's Stated Justification**: What the comment claims holds at this
    program point.
3.  **Syntactic/Local Proof Check**: What the surrounding types, trait bounds,
    dominating runtime checks (`assert!`, `if len < ...`, `.get()`,
    `.checked_mul()`), synchronization primitives, and lifetimes actually
    guarantee in code.

Follow a two-pass verification order: first derive the required preconditions
and check whether the surrounding code enforces them (ignoring the comment
prose); only then check whether the `// SAFETY:` comment accurately states that
proof. An explanatory comment without an enforcement mechanism in types, bounds,
caller `# Safety` contracts, or control flow is an **unproven safety claim**,
not a valid discharge of the obligation. Check that every factual claim in the
comment (including where a value or handle originates) matches actual data flow
and that every callee precondition is addressed; flag inaccurate claims or
omitted preconditions as documentation defects even when they do not
independently cause UB. In particular, if an `unsafe` block sits inside a **safe
`fn`** and its `// SAFETY:` comment asserts a property of a caller-supplied
argument that is not checked in code, the function is unsound.

### Closed Proof Kernel Grouping (Deduplication) `[conv.dedup]`

When multiple `unsafe` operations within the same function or module fail due to
the exact same missing precondition or broken invariant (a single shared proof
kernel), group them into a single finding anchored at the root site rather than
emitting duplicate findings for each downstream operation.

## Criteria for `# Safety` documentation `[doc]`

A `# Safety` section must satisfy all criteria in this section.

### 1. Name the responsible party `[doc.party]`

State whether the obligations are on the caller, implementer, linker, host
environment, foreign code, whole program, or some combination.

Use this for unsafe functions:

```rust
/// # Safety
///
/// The caller must ensure ...
```

Use this for unsafe traits:

```rust
/// # Safety
///
/// Implementors must ensure ...
```

Do not use vague subjects such as "it must be ensured." Say who must ensure it.

### 2. Be complete enough to imply soundness `[doc.complete]`

The contract must include every precondition needed to prevent UB through this
API. A proof reviewer should be able to derive the safety of every internal
unsafe operation from:

-   the `# Safety` section;
-   local code facts;
-   documented dependency lemmas;
-   documented project-local invariants;
-   documented callee guarantees (`# Safety` postconditions, `# Safety-usable
    invariant`s);
-   Reference and std axioms.

Do not write:

```rust
/// # Safety
/// The pointer must be valid.
```

Write the exact validity required:

```rust
/// # Safety
///
/// The caller must ensure that `ptr` is non-null, properly aligned for `T`,
/// points to `len` consecutive initialized `T` values, is valid for reads of
/// `len * size_of::<T>()` bytes, and that the entire range lies within a
/// single live allocation.
```

Pointer validity is operation-specific. A pointer is not simply "valid" in the
abstract. It may be valid for one kind of access, one byte range, one lifetime,
or one aliasing mode, but invalid for another.

### 3. Specify temporal scope `[doc.temporal]`

Every obligation must say when it must hold.

Examples:

```rust
/// The memory must remain valid for reads for the entire lifetime `'a` of the
/// returned slice.
```

```rust
/// For the duration in which the returned `&mut T` is relied upon, the pointee
/// must not be accessed through any pointer or reference whose access is not
/// permitted by the applicable mutable-reference rules. `UnsafeCell` does not
/// relax the uniqueness guarantee of `&mut`; it only permits mutation of its
/// contents through shared references.
```

```rust
/// For `!Unpin` data, the pointee must remain pinned in memory (never moved,
/// deallocated, or repurposed without dropping) until its destructor completes.
/// Dropping a temporary `Pin<&mut T>` wrapper does not release this obligation.
```

```rust
/// For this unsafe async function, `ptr` must remain valid until the returned
/// future is dropped or completes.
```

Do not say only "during the call" unless the obligation truly ends before the
function returns. Returned references, futures, iterators, guards, trait
objects, raw handles, and pinned values often extend obligations beyond the
initial call.

### 4. Specify byte ranges, allocation identity, alignment, and initialization `[doc.ranges]`

For pointer, slice, buffer, allocation, and FFI APIs, the contract must state
every relevant low-level condition:

-   read validity vs write validity;
-   exact byte count;
-   exact element count;
-   alignment for the accessed type;
-   non-nullness;
-   initialization state;
-   Rust value validity for type `T`;
-   allocation liveness;
-   whether the entire range lies in one allocation;
-   provenance or allocation origin when relevant;
-   aliasing and exclusivity;
-   mutation permissions;
-   arithmetic constraints;
-   maximum size constraints such as `isize::MAX`;
-   no address-space wraparound;
-   deallocation layout, allocator identity, and capacity when reconstructing
    ownership.

Example:

```rust
/// # Safety
///
/// The caller must ensure that:
///
/// 1. `ptr` is non-null and aligned for `T` (e.g. `NonNull::dangling()` for ZSTs or zero capacity).
/// 2. If `size_of::<T>() != 0 && cap != 0`, `ptr` was allocated by the global allocator
///    with layout `Layout::array::<T>(cap).unwrap()`, and `cap` is the allocation capacity.
/// 3. The first `len` elements are initialized valid `T` values.
/// 4. `len <= cap`.
/// 5. `cap * size_of::<T>() <= isize::MAX as usize`.
/// 6. No other owner will read, write, drop, or deallocate the allocation after
///    this function takes ownership.
```

Unlike raw pointers, Rust reference parameters (`&T`, `&mut T`) on an `unsafe
fn` already enforce non-nullness, alignment, and call-duration aliasing through
the type system. Do not require `# Safety` to restate those baseline reference
invariants; document only additional obligations (such as lifetimes or
non-aliasing extending beyond the call, or uninitialized out-parameters per
`[ref.uninit]`).

### 5. Distinguish validity, initialization, and aliasing `[doc.validity-init-aliasing]`

These are separate proof obligations.

A pointer can be:

-   non-null but dangling;
-   live but misaligned;
-   aligned but not initialized;
-   initialized but invalid for type `T`;
-   valid for reads but not writes;
-   valid for writes but not reads of initialized `T`;
-   valid for one byte range but not another;
-   valid at one time but invalid after reallocation or deallocation;
-   valid for raw access but not valid for creating a reference;
-   non-aliasing at one point but aliased after a callback or reentrant call.

Never collapse these into "valid pointer." State each property explicitly when
relevant.

### 6. Do not rely on folklore facts `[doc.folklore]`

Reject any proof sentence whose source is "everyone knows Rust works this way."

Examples of facts that must be grounded in Reference or std docs:

| Claimed fact                         | Required source               |
| ------------------------------------ | ----------------------------- |
| `bool` has only two valid values     | Rust Reference validity rules |
| a reference must be non-null,        | Rust Reference validity rules |
: aligned, and non-dangling            :                               :
| zero-length slices still need        | `slice::from_raw_parts` /     |
: non-null aligned pointers            : `from_raw_parts_mut` docs     :
| `ptr::read` creates a bitwise copy   | `ptr::read` docs              |
: and can cause double-use issues for  :                               :
: non-`Copy` values                    :                               :
| `ptr::write` does not drop the old   | `ptr::write` docs             |
: value                                :                               :
| unaligned packed-field raw pointer   | `ptr::read_unaligned` docs    |
: creation must avoid an intermediate  :                               :
: reference                            :                               :
| `transmute` requires both source and | `mem::transmute` docs         |
: result to be valid at their types    :                               :
| `Vec::from_raw_parts` requires matching | `Vec` docs                    |
: allocator layout/capacity when `cap > 0`:                               :
: and `size_of::<T>() > 0`; otherwise     :                               :
: non-null aligned pointer & `len <= cap` :                               :
| raw pointer arithmetic has           | primitive pointer docs        |
: same-allocation and `isize`          :                               :
: constraints                          :                               :

The safety proof should cite or paraphrase exact contracts rather than importing
informal knowledge.

### 7. Do not impose hidden safety obligations on safe callers `[doc.hidden-obligations]`

A safe function must not require the caller to uphold unchecked memory-safety
preconditions. If such preconditions are required, the function should be
`unsafe` or the function should validate the preconditions dynamically.

Public safe API surfaces include more than `pub fn`. Public fields,
constructors, safe methods, safe trait methods, and macro-generated APIs all
count as safe API surfaces. Treat all of the following as surfaces that safe
caller code may use adversarially:

-   public fields;
-   public constructors and builder methods;
-   public safe methods and inherent impls;
-   safe trait methods and safe trait impl surfaces;
-   public macros and proc macros;
-   macro-generated APIs;
-   re-exported APIs;
-   safe callbacks, closures, comparators, allocators, and trait methods
    accepted by public APIs;
-   public types whose auto traits, blanket impls, `Deref`, `Drop`, or interior
    mutability can affect unsafe invariants.

A public field is a safe mutator. A public constructor is a safe
invariant-establishing boundary. A macro-generated safe function is still a safe
function. If any such surface lets safe caller code create a value or state that
later makes internal unsafe code unsound, the abstraction is unsound unless the
condition is dynamically checked, made impossible by the type system, or moved
behind an unsafe contract.

Bad:

```rust
/// Caller must pass a pointer valid for reads of `len` elements.
pub fn from_ptr<T>(ptr: *const T, len: usize) -> &'static [T] {
    unsafe { core::slice::from_raw_parts(ptr, len) }
}
```

The caller can call this safe function with an invalid pointer. That would let
safe code trigger UB. The function is unsound.

Use a different heading for internal invariants of safe types:

```rust
/// # Invariants
///
/// `ptr` is either null or points to an allocation created by `Box<T>`.
```

Do not write a `# Safety` section for a safe API to shift unchecked
memory-safety obligations onto a safe caller.

This rule applies to private helper functions as well. Do not rely on module
privacy to hide memory-safety preconditions on a safe function. If a private
helper function must only be called under certain conditions to prevent UB, mark
it `unsafe` and document those conditions under `# Safety` (optional for a
nested `unsafe fn`, `[conv.nested-fn]`). Do not make it safe
and rely on "internal module invariants" without an explicit safety contract, as
future changes to the module might violate those invariants.

**Exception for FFI-exported functions (`extern "C"`):** The rule against safe
functions imposing unchecked preconditions applies to **safe Rust callers**.
Every call from C or C++ is already outside Rust's type-system guarantees on the
foreign side. A `pub extern "C" fn` (or Crubit/UniFFI export) that accepts
references or `Option<&T>` / `Option<&mut T>` (e.g., so `cbindgen` emits `T*`
while Rust gets automatic null checking via niche optimization) does **not**
need to be marked `unsafe extern "C" fn` if safe Rust callers cannot cause UB
through its signature:

-   If a `pub extern "C" fn` takes `Option<&T>` or `Option<&mut T>`, safe Rust
    callers are already forced by the compiler to pass valid, aligned,
    non-aliasing references. Satisfying alignment, dereferenceability, and
    non-aliasing on the C/C++ side is the foreign caller's responsibility. Do
    not flag such a function for lacking `unsafe` or demand raw pointers `*mut
    T` instead of `Option<&mut T>`.
-   By contrast, if a `pub extern "C" fn` accepts raw pointers (`*const T` or
    `*mut T`) and dereferences them internally without validating them, it
    **must** be marked `unsafe extern "C" fn` (with `# Safety` documentation),
    because otherwise *safe Rust* code could call it with a dangling or invalid
    pointer and trigger UB.
-   For C/C++ out-parameters passed as `&mut T` or `Option<&mut T>` (which C/C++
    callers commonly pass pointing to uninitialized stack memory), apply the
    [Uninitialized memory behind references (`UCG#414`)](#uninitialized-memory-behind-references-ucg414)
    rules below.
-   Safe Rust APIs wrapping foreign state may rely on invariants actually
    upheld by foreign code (as a project-local FFI invariant
    `[evidence.project]` or trusted foreign contract `[evidence.deps]`, such
    as non-concurrent foreign mutation) without being `unsafe fn`, provided
    safe Rust code cannot violate them. If such an upheld foreign invariant is
    undocumented, flag incomplete documentation rather than demanding
    `unsafe fn`; if foreign code is untrusted or may concurrently mutate the
    state without synchronization, flag a soundness bug.
-   When an FFI binding generator (such as UniFFI) cannot express `unsafe fn` or
    `unsafe trait` on FFI-only entry points or callback interfaces, do not treat
    the missing `unsafe` keyword on the FFI boundary itself as a soundness bug
    when foreign-side preconditions are documented. Still flag actual UB in the
    body, raw integer-to-pointer handles where the generator supports safe
    opaque objects or validated handle tables, and safe-Rust exposure outside an
    FFI-only boundary (where restricting Rust visibility or wrapping Rust-side
    adapters in `unsafe` is possible).

### 8. Do not strengthen contracts you do not own `[doc.no-strengthen]`

For unsafe functions inside traits, the implementation cannot arbitrarily
require stricter preconditions than the trait method's contract allows. A caller
who satisfies the trait-defined contract must be able to call the implementation
soundly.

Bad pattern:

```rust
unsafe trait Trait {
    /// # Safety
    /// Caller must pass any non-null pointer.
    unsafe fn f(ptr: *const u8);
}

struct Impl;

unsafe impl Trait for Impl {
    /// # Safety
    /// Caller must pass a pointer to at least 16 initialized bytes.
    unsafe fn f(ptr: *const u8) {
        // implementation relies on stronger condition
    }
}
```

The implementation has silently strengthened the trait contract. Unsafe code
using the trait may call according to the trait contract, not the
implementation's private contract. This is unsound unless the trait contract
permits the strengthening.

### 9. Separate semantic preconditions from memory-safety preconditions `[doc.semantic-vs-memory]`

A function may have ordinary semantic requirements, but memory-safety
requirements belong in `# Safety` only if violation can lead to UB.

For safe APIs, semantic preconditions must be handled safely:

-   return `Result`;
-   panic;
-   clamp;
-   ignore;
-   validate;
-   document as a logic error that cannot cause UB.

For unsafe APIs, the `# Safety` section must contain all unchecked memory-safety
preconditions. Do not hide memory-safety preconditions in prose under `#
Panics`, `# Errors`, examples, type names, module docs, or comments elsewhere.

### 10. Include postconditions when unsafe callers may rely on them `[doc.postconditions]`

A `# Safety` section should usually state not only what the caller must
guarantee, but also what the function guarantees in return when those
preconditions hold.

Examples:

```rust
/// If these preconditions hold, the returned slice contains exactly the `len`
/// initialized `T` values starting at `ptr`, and no safe operation on the slice
/// can mutate the memory except through `UnsafeCell`.
```

```rust
/// If these preconditions hold, this function takes exclusive ownership of the
/// allocation and will deallocate it exactly once using the original layout.
```

Postconditions are especially important for unsafe traits and unsafe
constructors whose results are later used by safe code or other unsafe proofs.

### 11. Do not rely on the absence of an impl `[doc.absent-impl]`

An `unsafe impl`'s obligation must be discharged with facts that remain true
under program extension: new crates, new types, new impls. The impl set of a
safe trait is open and extendable by safe code, and the absence of a trait
implementation on a type is not such a fact.

The suspect pattern:
```rust
/// # Safety
/// If a type implements both `UnsafeTr` and `SafeTr`, `SafeTr` must behave
/// a certain way.
unsafe trait UnsafeTr {}
```

This conditions an unsafe obligation on the behavior of a safe trait.
Whichever impl completes the pair `UnsafeTr + SafeTr` last decides soundness,
and the `SafeTr` half can be completed in safe code. Classify as follows.

Bad:

1.  The unsafe trait is dyn-compatible. Downstream safe code may write:

    ```rust
    trait Sub: UnsafeTr {}
    impl SafeTr for dyn Sub { // impl that behaves incorrectly }
    ```
    `dyn Sub: UnsafeTr` holds via the built-in supertrait impl; no `unsafe`
    appears downstream. Reject the contract as designed unless the defining
    crate owns a blanket `impl<T: UnsafeTr + ?Sized> SafeTr for T` (making
    every such downstream impl a coherence error), or the unsafe trait is
    non-dyn-compatible *by construction* — an explicit dyn-incompatible
    supertrait or other property that would be a semver-breaking-change
    to remove. A bare marker trait is dyn-compatible by default.

2.  A blanket `unsafe impl` over a `#[fundamental]` constructor:

    ```rust
    unsafe impl<T: UnsafeTr> UnsafeTr for Box<T> {}
    ```

    No party can discharge this. A downstream crate owning `Local` may
    soundly write `unsafe impl UnsafeTr for Local` (vacuous: `Local` has no
    `SafeTr` impl) and then, because `Box` is fundamental, legally write
    `impl SafeTr for Box<Local>` in safe code. `Box<Local>: UnsafeTr +
    SafeTr` now violates a contract that no single impl broke. Reject
    fundamental blankets under a conditional cross-trait contract unless the
    defining crate owns the matching safe-trait blanket for the same coverage
    (`impl<T: UnsafeTr> SafeTr for Box<T>`).

Iffy (accept, with an explicit label):

3.  Coherence-based negative reasoning about a concrete local type:

    ```rust
    // dyn-incompatible; same safety requirements.
    unsafe trait UnsafeTr: Sized {}

    // SAFETY: `ExampleStruct` has no `SafeTr` impl in this crate, and
    // the orphan rule prevents any other crate from adding one, so the
    // conditional obligation is vacuous.
    unsafe impl UnsafeTr for ExampleStruct {}
    ```

    Sound today, but only because current coherence rules forbid the downstream
    impl. The orphan rule exists to make enforcing coherence easier, but it is
    not a stated soundness guarantee, and active proposals would weaken it.
    Accept only when cases 1 and 2 are absent (non-dyn-compatible unsafe trait,
    no fundamental blankets) and the premise is flagged as orphan-rule-reliant
    so it can be found and re-audited if coherence rules change. Flag as fragile
    and prefer a restructuring below.

Good:

-   Move the constrained behavior into the unsafe trait itself, so each
    `unsafe impl` carries the obligation directly (such as by making `SafeTr`
    a supertrait, or tying the constrained behaviour to an unsafe marker
    trait which is a subtrait of both).
-   Validate dynamically before unsafe reliance (check the returned value,
    then use the checked value).
-   Have the defining crate own the safe trait's impl for the entire
    `T: UnsafeTr + ?Sized` coverage, closing the impl set by coherence.
-   Seal the safe trait, with sealing airtight per the sealing rule.

## Criteria for safety comments `[comment]`

A safety comment (e.g., using `// safety:`, `// SAFETY:`, or doc comment
equivalents like `/// safety:`) must answer all five questions in this section,
plus any specialized rule that applies to the operation, such as reference
creation, FFI, global state, or target-feature-sensitive execution.

### 1. What exact unsafe operation is being justified? `[comment.operation]`

Bad:

```rust
// SAFETY: This is safe.
unsafe { ptr.add(i).read() }
```

Good:

```rust
// SAFETY:
// Justifies both:
// 1. `ptr.add(i)`
// 2. `.read()` from the resulting pointer
unsafe { ptr.add(i).read() }
```

Stricter rule: prefer one unsafe operation per unsafe block. If a block contains
multiple unsafe operations, the comment must itemize and prove each one
separately.

### 2. What contract is being discharged? `[comment.contract]`

The comment must name the contract source and the relevant obligations.

Example:

```rust
// SAFETY:
// Contract from `ptr::read`: `src` must be valid for reads, properly aligned,
// and point to an initialized `T`.
let value = unsafe { src.read() };
```

For raw pointer arithmetic:

```rust
// SAFETY:
// Contract from `ptr.add`: the offset in bytes must fit in `isize`; if the
// offset is non-zero, the original pointer must be derived from an allocation,
// and the entire range from the original pointer to the result must remain in
// bounds of that allocation without address-space wraparound.
let p = unsafe { ptr.add(i) };
```

Do not merely say "bounds checked above" unless the callee contract is only a
bounds obligation. Most pointer operations have allocation, alignment,
initialization, provenance, aliasing, and size obligations too.

### 3. Which premises prove the contract? `[comment.premises]`

Every premise must be classified as one of:

-   Rust Reference or std axiom;
-   documented dependency lemma;
-   caller precondition from this function's `# Safety` section;
-   implementer precondition from an unsafe trait's `# Safety` section;
-   documented type invariant;
-   documented module invariant;
-   runtime check;
-   control-flow fact;
-   type-system fact;
-   postcondition from a previous proved operation, or documented by a callee
    under its `# Safety` or `# Safety-usable invariant`.

Bad:

```rust
// SAFETY: `i` is in bounds.
let x = unsafe { slice.get_unchecked(i) };
```

Good:

```rust
// SAFETY:
// Contract from `get_unchecked`: `i < slice.len()`.
// Evidence: this branch is reached only after `if i < slice.len()` succeeds.
// `slice` is immutably borrowed and no intervening code can change its length.
// Therefore `i` is a valid element index for `slice` at this call.
let x = unsafe { slice.get_unchecked(i) };
```

### 4. Why do the premises still hold at this program point? `[comment.still-hold]`

The proof must account for intervening code.

Bad:

```rust
// SAFETY: We checked the length above.
unsafe { v.set_len(len) }
```

Good:

```rust
// SAFETY:
// Contract from `Vec::set_len`: `len <= capacity`, and the first `len`
// elements must be initialized.
// Evidence:
// - `len <= v.capacity()` was checked above.
// - Since that check, no code has mutated, reallocated, or moved `v`.
// - The loop initialized exactly indices `0..len` using `MaybeUninit::write`;
//   the loop counter is local and cannot be changed by external code.
// Therefore the new length exposes only initialized elements and does not exceed
// capacity.
unsafe { v.set_len(len) }
```

Many comments fail because they cite a fact that was true earlier but may have
been invalidated by mutation, reallocation, aliasing, callbacks, drops, panics,
or interior mutability.

### 5. What state changes after the unsafe operation? `[comment.state-change]`

Unsafe comments must document postconditions when the operation changes
ownership, initialization, aliasing, lifetime, pinning, or drop obligations.

Example for `ptr::read`:

```rust
// SAFETY:
// Contract from `ptr::read`: `src` is valid for reads, properly aligned, and
// points to an initialized `T`.
// Evidence: ...
// Postcondition: the value at `src` has been bitwise-copied out. Because `T`
// may be non-`Copy`, this code must not later treat the original location as an
// initialized owned `T` unless it is overwritten without first being dropped.
let value = unsafe { src.read() };
```

Postconditions are mandatory for operations such as:

-   `ptr::read`
-   `ptr::write`
-   `ptr::copy` / `copy_nonoverlapping`
-   `MaybeUninit::assume_init`
-   `Vec::set_len`
-   `Vec::from_raw_parts`
-   `Box::from_raw`
-   `slice::from_raw_parts`
-   `mem::transmute`
-   `ManuallyDrop` operations
-   raw allocation or deallocation
-   FFI calls that transfer ownership
-   pin projection
-   partially initialized arrays or buffers

## Authoring guidance `[auth]`

This section says how to write safety text well. Reviewers do not flag
departures from it; they flag a missing or false proposition.

### Procedure for writing a safety comment `[auth.procedure]`

When adding a `// SAFETY:` comment, follow this step-by-step procedure:

1.  **Identify the unsafe operations**: Locate all `unsafe` blocks, `unsafe fn`
    calls, `unsafe impl`s, or unsafe attributes.
2.  **Determine the safety contracts**: Look up the exact safety contracts for
    each operation in the Rust Reference or standard library documentation. Do
    not guess.
3.  **Audit the surrounding code**: Trace the inputs, lifetime bounds, and state
    transitions of the surrounding code to ensure they satisfy the safety
    contracts.
4.  **Write the proof**: Write the `// SAFETY:` comment, explaining step-by-step
    how the contracts are met using the classified premises (Axioms,
    Preconditions, Invariants, Local Facts).
5.  **Verify**: Re-read the code and the proof to ensure there are no logical
    gaps.

### State only the property `[auth.property-only]`

A `Safety invariant:` comment or a `# Safety` section states propositions.
Keep the following out of it:

-   **Origin.** Do not specify which constructor or operation first
    established the property.
-   **Maintainers.** Do not list the sites that currently uphold the invariant.
    Each operation that might break the invariant (e.g., a write) must show
    how it maintains the invariant.
-   **Dependents.** Do not list the sites that rely on the invariant. Each
    user of the invariant cites it in its `// SAFETY:` comment.
-   **Rationale.** Do not justify a clause inside it. Rationale belongs in
    implementation comments separate from the proposition.

Bad (specifies the origin, lists maintainers and dependents):

```rust
struct Node {
    // Safety invariant: `buf` is null or was allocated by `self.alloc()`, the
    // allocator `Node::new_in()` installed. `push_text()` allocates through
    // `self.alloc()`; `set_literal()` allocates through the parser's allocator,
    // which is the same one; `set_info()` copies a buffer that came from any
    // other allocator. `Drop` and `set_literal()` free the previous `buf`
    // through `self.dealloc()`.
    buf: *mut u8,
}
```

Good:

```rust
struct Node {
    // Safety invariant: `buf` is null or was allocated by `self.alloc()` with
    // `Layout::array::<u8>(self.cap)`.
    buf: *mut u8,
}
```

Note that "allocated by `self.alloc()` with this layout" in this case is a part
of the property, not a mere cross-reference to an origin.

This rule also applies to a `# Safety` section. Bad (origin, rationale):

```rust
/// # Safety
///
/// `ptr` must be null or allocated by `new_in()` through `self.alloc()`,
/// because `Drop` frees it through `self.dealloc()`. Pointers from
/// `self.take_buf()` qualify.
pub unsafe fn set_buf(&mut self, ptr: *mut u8, cap: usize)
```

Good:

```rust
/// # Safety
///
/// `ptr` must be null or allocated by `self.alloc` with
/// `Layout::array::<u8>(cap)`. `self` takes ownership of the allocation.
pub unsafe fn set_buf(&mut self, ptr: *mut u8, cap: usize)
```

Note that "`self` takes ownership of the allocation" is a postcondition the
caller must know (`[doc.postconditions]`), not a statement about dependents.

### Cite a contract; do not copy it `[auth.cite-contract]`

When a function's `# Safety` requires an argument to satisfy another contract (a
type invariant, a function's postcondition, a callback's contract), link that
contract:

```rust
/// - `callback`: `None`, or a function meeting the [`CallbackTy`] `# Safety`
///   contract.
```

Do not paste the contract's text: copies drift, and an intra-doc link lets
rustdoc catch a rename.

This rule only applies to a `# Safety` section that delegates part of its
contract to another documented contract. It does not apply to `// SAFETY:`
proofs: a proof still enumerates the callee's obligations and discharges them
one by one (`[comment.contract]`).

## Required proof topics checklist `[topics]`

For every unsafe site, check whether each topic is relevant. If relevant, the
proof must address it explicitly.

| Topic               | What the proof must establish                          |
| ------------------- | ------------------------------------------------------ |
| UB scope            | Safe code cannot trigger UB through this abstraction   |
:                     : without crossing an unsafe contract.                   :
| Operation identity  | The exact unsafe operation or unsafe contract being    |
:                     : discharged is named.                                   :
| Pointer validity    | Operation-specific validity: read/write, byte range,   |
:                     : liveness, provenance/allocation, alignment.            :
| Nullness            | Whether null is permitted; references and slices often |
:                     : require non-null even for zero-size or zero-length     :
:                     : cases when docs say so.                                :
| Alignment           | Alignment for the accessed type, not merely            |
:                     : byte-addressability.                                   :
| Initialization      | Memory contains initialized values where the operation |
:                     : reads, drops, or exposes initialized values (for       :
:                     : uninitialized memory behind references, see            :
:                     : [UCG#414](#uninitialized-memory-behind-references-ucg414)). :
| Type validity       | Values satisfy Rust validity invariants, such as valid |
:                     : discriminants, valid references, valid `bool`, valid   :
:                     : `char`, valid `NonZero*`, and valid enum tags.         :
| Aliasing            | Shared/mutable reference rules, exclusivity,           |
:                     : `UnsafeCell`, raw pointer interleavings, and no        :
:                     : invalid reference creation.                            :
| Reference creation  | Every produced reference or reference-like owner is    |
:                     : valid at creation; narrow creation is preferred but    :
:                     : not sufficient.                                        :
| Mutability          | No mutation through immutable/shared references except |
:                     : through `UnsafeCell`; no mutation of immutable bytes.  :
| Allocation identity | Whole range lies in one allocation when required;      |
:                     : allocator, layout, capacity, and alignment match when  :
:                     : reconstructing ownership.                              :
| Pointer arithmetic  | Same-allocation range, `isize` fit, no wraparound, no  |
:                     : out-of-bounds projection when the API requires         :
:                     : in-bounds.                                             :
| Temporal scope      | Each obligation states what event ends it. Do not infer |
:                     : that dropping a temporary reference, guard, iterator,  :
:                     : future, or `Pin<Ptr>` ends obligations attached to the :
:                     : underlying allocation, pointee, or async operation.    :
| Ownership           | Exactly one owner is responsible for                   |
:                     : drop/deallocation; ownership transfers are explicit.   :
| Drop / destructor   | No double drop, use-after-move, or drop of              |
: elision             : uninitialized storage. Safety must not depend on a     :
:                     : destructor running: safe code may use `mem::forget`,   :
:                     : leak a guard or proxy, or form reference cycles. A     :
:                     : leak may be acceptable; later safe access to invalid   :
:                     : state is not.                                          :
| Panic / unwind      | Treat every call to caller-controlled safe code as a   |
:                     : potential panic and reentrancy point. At each such     :
:                     : point, invariants are either fully restored or         :
:                     : protected so unwinding can leak but cannot expose UB,  :
:                     : double-drop, or invalid state.                         :
| FFI/ABI             | Correct ABI, FFI-safe representations, valid foreign   |
:                     : contracts, unwind behavior, ownership transfer,        :
:                     : retention behavior, callbacks, global state, and       :
:                     : target-platform assumptions. A Rust panic reaching a   :
:                     : non-`-unwind` ABI boundary (e.g. `extern "C"`) safely  :
:                     : aborts after running local Rust destructors rather     :
:                     : than unwinding across FFI; cross-boundary unwinding is :
:                     : UB only when a panic exits an `-unwind` ABI (e.g.      :
:                     : `extern "C-unwind"`) into a foreign frame that cannot  :
:                     : handle it, or when a foreign exception enters Rust     :
:                     : across a non-`-unwind` ABI or into `catch_unwind`.     :
| Global state        | Global or process-wide state is assumed                |
:                     : concurrent/reentrant unless synchronization or an      :
:                     : explicit out-of-band guarantee proves otherwise.       :
| Configuration       | Every supported                                        |
: matrix              : cfg/feature/target/SIMD/allocator/debug/generated-code :
:                     : combination in scope is sound.                         :
| Concurrency         | No data races; atomics, locks, or other                |
:                     : synchronization justify shared mutation.               :
| Memory ordering /   | When atomics publish data or transfer ownership        |
: happens-before      : between threads, identify the precise synchronization  :
:                     : edge (e.g. Release store synchronizes-with Acquire     :
:                     : load), the data it orders, and why the chosen          :
:                     : orderings establish the needed happens-before          :
:                     : relationship.                                          :
| Mixed-size /        | When atomic and non-atomic accesses, or differently    |
: overlapping atomics : sized atomic accesses, may refer to overlapping bytes,  :
:                     : prove the access pattern is permitted by the           :
:                     : documented memory model. Do not infer safety merely    :
:                     : from each individual operation being atomic.           :
| Mutex poisoning     | Mutex and RwLock poisoning is advisory. If memory      |
:                     : safety depends on a lock-protected invariant, prove    :
:                     : the invariant is restored or inaccessible after a      :
:                     : panic without assuming poisoning always occurs or is   :
:                     : always checked.                                        :
| Generic wrapper     | For a type that logically borrows, owns, or may drop   |
: semantics           : data not represented by ordinary Rust fields, verify   :
:                     : that its inferred variance, `PhantomData` markers, and :
:                     : drop-check behavior match the real lifetime and        :
:                     : ownership contract.                                    :
| Reentrancy          | Caller-provided callbacks or trait methods cannot      |
:                     : observe or exploit broken intermediate invariants.     :
| Safe trait laws     | Unsafe code does not rely on caller-provided safe      |
:                     : trait implementations being semantically correct.      :
| Dependency trust    | Any reliance on safe dependency semantics is           |
:                     : deliberate, documented when proof-relevant, and does   :
:                     : not extend to caller-supplied code.                    :
| Traits              | Unsafe trait implementer obligations are satisfied and |
:                     : not silently strengthened.                             :
| Pinning             | Identify the pointee and the event that ends its        |
:                     : pinning guarantee—commonly destruction of the          :
:                     : pointee. Dropping a temporary `Pin<&mut T>` handle     :
:                     : alone does not make the pointee movable. Projection    :
:                     : and pinned-drop rules remain satisfied for the full    :
:                     : required duration.                                     :
| Layout/repr         | Any layout assumption is guaranteed by `repr`,         |
:                     : Reference, or std docs, not compiler accident.         :
| Nested layout /     | A direct representation guarantee for `A` and `B` does  |
: niches              : not automatically imply that `Outer<A>` and `Outer<B>` :
:                     : have the same layout, ABI, niches, or transmutability. :
:                     : Prove the enclosing representation from its own `repr` :
:                     : and documented guarantees. In particular, account for  :
:                     : niche suppression by `UnsafeCell`.                     :
| Padding / object    | When code reads, compares, hashes, serializes,          |
: representation      : transmutes, or attempts to preserve a value's raw      :
:                     : bytes, prove that every observed byte is permitted to  :
:                     : be read and that no claim depends on padding being     :
:                     : initialized or preserved unless an authoritative       :
:                     : contract guarantees it.                                :
| Niche/validity      | Non-null/aligned/reference validity assumptions are    |
: optimizations       : respected even when data length is zero.               :
| Integer arithmetic  | Size computations are checked for overflow and         |
:                     : documented as mathematical-integer facts where APIs    :
:                     : require that.                                          :
| Interior mutability | `UnsafeCell`, `Cell`, `RefCell`, atomics, locks, and   |
:                     : global state are accounted for.                        :

### Copy Function-Pointer Statics `[topics.func-ptr]`

Calling a `Copy` method (such as `.expect(...)` or `.unwrap()`) on a `static
mut` holding `Option<unsafe fn(...)>` (or reading the function pointer by value)
copies the function pointer by value and does **not** create a long-lived shared
reference (`static_mut_refs` UB) across the subsequent indirect call, provided
no concurrent mutation races with the read.

## Core axiom lookup discipline `[axiom]`

When a proof relies on a Rust fact, trace it to the relevant Reference or std
documentation.

### Undefined behavior and validity `[axiom.ub]`

Use the Rust Reference for:

-   the list of behavior considered undefined;
-   the fact that the UB list is not necessarily exhaustive;
-   dangling or misaligned place access;
-   breaking pointer aliasing rules;
-   mutating immutable bytes;
-   producing invalid values;
-   validity requirements for primitive types;
-   validity requirements for references and `Box`;
-   validity requirements for arrays, tuples, structs, and enums;
-   layout facts guaranteed by `repr` attributes.

Example proof phrasing:

```rust
// AXIOM: The Reference requires a `bool` value to be either `0` or `1`.
// Evidence: `b` was produced by comparing two integers, not by reading raw
// bytes as `bool`. Therefore `b` is a valid `bool`.
```

### Standard-library unsafe contracts `[axiom.std]`

Use the std docs for exact contracts of standard-library unsafe APIs. Do not
approximate.

Common APIs that require exact contract extraction:

-   `core::slice::from_raw_parts`
-   `core::slice::from_raw_parts_mut`
-   raw pointer `read`, `write`, `copy`, `copy_nonoverlapping`
-   raw pointer `add`, `sub`, `offset`, `offset_from`
-   `core::ptr::read_unaligned`
-   `core::mem::transmute`
-   `MaybeUninit::assume_init`
-   `Vec::set_len`
-   `Vec::from_raw_parts`
-   `Box::from_raw`
-   `CString::from_raw`
-   `Arc::from_raw`
-   `Rc::from_raw`
-   allocator APIs
-   `Pin::new_unchecked`
-   `Pin::map_unchecked` and related projection APIs
-   `NonNull::new_unchecked`
-   `str::from_utf8_unchecked`
-   unchecked indexing APIs
-   SIMD and target-feature APIs

For each such call, copy the contract into proof obligations and discharge them
one by one.

## Reject patterns `[rej]`

The following patterns should fail review.

### 1. "Pointer is valid" `[rej.pointer-valid]`

Reject:

```rust
// SAFETY: `ptr` is valid.
unsafe { ptr.read() }
```

Require:

```rust
// SAFETY:
// Contract from `ptr::read`: `ptr` must be properly aligned, valid for reads of
// `size_of::<T>()` bytes, and point to an initialized `T`.
// Evidence:
// - ...
```

For slices or ranges, require the full range:

```rust
// SAFETY:
// `ptr` is non-null, aligned for `T`, valid for reads of
// `len * size_of::<T>()` bytes, points to `len` initialized `T`s, and the full
// range lies in one live allocation.
```

### 2. "Caller guarantees it" `[rej.caller-guarantees]`

Reject:

```rust
// SAFETY: The caller guarantees this.
unsafe { callee(ptr, len) }
```

Require:

```rust
// SAFETY:
// Contract from `callee`: requires P, Q, and R.
// By this function's `# Safety` contract, the caller guarantees P and Q.
// Local check `len <= cap` plus invariant I imply R.
// No intervening code can invalidate P, Q, or R.
// Therefore all obligations of `callee` are satisfied.
unsafe { callee(ptr, len) }
```

### 3. "Miri passes" `[rej.miri-passes]`

Reject as proof:

```rust
// SAFETY: Miri passes.
unsafe { ... }
```

Miri, fuzzing, sanitizers, compiler lints, tests, model checking, and examples
are bug-finding or confidence-building tools. They are not axioms and do not
replace a proof. Similarly, while `const { assert!(...) }` is a valid proof
premise for the safe expression it asserts (for example, `N > 5` or `size_of`),
an `unsafe` operation passing `const` evaluation (CTFE) does not prove it is
sound or substitute for a documented layout or UB guarantee.

Acceptable use:

```rust
// Not a proof premise: Miri tests cover this path. The proof is above.
```

A test provides evidence only if it would actually fail if UB is present. For
example, a test that builds a reference from a dangling pointer but never loads
through it does execute UB, but would likely pass under ASan nevertheless.

### 4. "Zero length means null is fine" `[rej.zero-len-null]`

Reject for slice references:

```rust
// SAFETY: `len == 0`, so null is okay.
let s = unsafe { core::slice::from_raw_parts(core::ptr::null(), 0) };
```

The standard-library slice constructors require non-null aligned pointers even
for zero-length slices and ZSTs. Use a proper dangling-but-non-null aligned
pointer where the API permits it.

### 5. Packed field address through intermediate reference `[rej.packed-ref]`

Reject:

```rust
let p = &packed.field as *const Field;
let value = unsafe { p.read_unaligned() };
```

Creating the intermediate reference to a packed field may itself violate
alignment requirements. Use raw address-of syntax when forming a raw pointer for
unaligned access:

```rust
let p = &raw const packed.field;
let value = unsafe { p.read_unaligned() };
```

### 6. "Transmute because same size" `[rej.transmute-size]`

Reject:

```rust
// SAFETY: Same size.
let b: B = unsafe { core::mem::transmute::<A, B>(a) };
```

Require proof that:

-   source and destination have the same size;
-   the source value is valid at type `A`;
-   the resulting bits are valid at type `B`;
-   alignment and layout assumptions are documented;
-   pointer/integer provenance assumptions are valid;
-   ownership and drop obligations are not duplicated or lost;
-   there is no safer conversion.

`transmute` is a last-resort operation. Same size is necessary but not
sufficient. Transmuting between types without a documented layout guarantee is
unsound—even inside a `const` check—not merely a missing safety comment.

#### Non-Compositionality of Niches and Outer Layouts

Never assume that layout equivalence of inner types composes to outer types: -
Although `UnsafeCell<T>` and `MaybeUninit<T>` have identical size and alignment
to `T`, wrapping `T` inside them inhibits or changes niche optimizations for
enclosing types. - For example, `Option<core::ptr::NonNull<u8>>` is 8 bytes due
to null-pointer niche optimization, whereas
`Option<core::cell::UnsafeCell<core::ptr::NonNull<u8>>>` or
`Option<core::mem::MaybeUninit<core::ptr::NonNull<u8>>>` may be 16 bytes. -
Transmuting between `Outer<T>` and `Outer<UnsafeCell<T>>` or
`Outer<MaybeUninit<T>>` is unsound unless the layout of the entire outer type is
explicitly proved.

#### Padding and Raw Byte Access

When code reads, compares, hashes, serializes, or transmutes raw struct bytes: -
Padding bytes are uninitialized by default and not preserved across typed
moves/copies. - Reading or hashing `size_of::<T>()` raw bytes behind `&T` is
invalid whenever `T` contains uninitialized padding. - Fieldwise operations
should be preferred over whole-object raw byte operations.

### 7. "Vec owns this pointer" `[rej.vec-owns]`

Reject:

```rust
// SAFETY: This came from a Vec.
let v = unsafe { Vec::from_raw_parts(ptr, len, cap) };
```

Require proof of:

-   **When `size_of::<T>() != 0 && cap != 0`**:
    -   original allocator identity;
    -   exact allocation layout (`Layout::array::<T>(cap)`);
    -   alignment equality, not merely compatibility;
    -   capacity from the original allocation;
    -   allocation size constraints (`cap * size_of::<T>() <= isize::MAX as
        usize`);
-   **When `size_of::<T>() == 0 || cap == 0`**:
    -   `ptr` is non-null and suitably aligned for `T` (e.g.
        `NonNull::dangling()`);
    -   no heap allocation required;
-   **In all cases**:
    -   `len <= cap`;
    -   first `len` elements initialized;
    -   ownership transfer;
    -   no other owner will use or deallocate the allocation;
    -   no double-drop or use-after-free path.

#### Sequencing Ownership Transfer

Prefer a consuming standard-library or project API such as `into_raw` or
`into_raw_parts` that ends the old ownership state while yielding the raw
components.

When manual extraction is unavoidable, disable the old owner's automatic `Drop`
(e.g. using `std::mem::ManuallyDrop`) before constructing any replacement owner.
After the replacement owner exists, do not read, move, pass, forget, or
otherwise use the invalidated old value. Audit every possible panic and
early-return point: failure may leak, but must not create two destructors for
the same resource or permit access through an invalid owner.

### 8. Safe trait law relied on for memory safety `[rej.trait-law]`

Reject:

```rust
// SAFETY: `iter.len()` tells us exactly how many elements will be yielded.
unsafe {
    write_items_without_capacity_checks(iter, dst, iter.len());
}
```

A caller-provided safe trait implementation may lie unless the property is
enforced by an unsafe trait contract, trusted dependency implementation, dynamic
validation, or the type system.

Require:

```rust
// SAFETY:
// This proof does not rely on caller-provided `ExactSizeIterator::len` for
// memory safety. Capacity is checked before every write, and `set_len` is called
// only for the number of elements actually initialized.
```

### 9. Callback cannot panic or reenter `[rej.no-panic]`

Reject:

```rust
// SAFETY: The callback just fills the buffer.
callback(&mut tmp);
unsafe { tmp.set_len(n) }
```

A caller-provided safe callback may panic, reenter, or mutate reachable state
through safe mechanisms. If invariants are temporarily broken, use guards or
avoid callbacks until invariants are restored.

### 10. Dependency trust confused with caller trust `[rej.dep-vs-caller]`

Reject:

```rust
v.sort_by(caller_comparator);
// SAFETY: `Vec::sort_by` sorts the vector, so binary search invariants hold.
unsafe { rely_on_sortedness_for_memory_safety(&v) }
```

`Vec::sort_by` may be trusted as a std dependency, but the caller-provided
comparator is not trusted for memory-safety-relevant semantic correctness. If
sortedness is memory-safety-critical, validate it or require an unsafe contract.

### 11. Proof by reading another function's body `[rej.other-body]`

Reject proofs that refer to the implementation (body) of another function
(including a caller, a callee, or a callback being passed around).

Exception: closures and `fn` items nested inside the function under review are
local code, and the proof may rely on their bodies (`[conv.nested-fn]`).
Stating the fact on the nested item is still preferred.

Require facts about other functions to be established in their documentation
comments. Unsafe functions state their postconditions in the `# Safety` section.
Safe functions use the `# Safety-usable invariant` section. Proofs cite these
facts. This applies equally to private helpers and private fields in other types
or crates: do not discharge a callee's `# Safety` precondition by citing internal
checks in its body, or rely on relationships with private fields of safe types
without a documented `# Safety-usable invariant`. Neither accept nor recommend
proofs that cite undocumented internals.

Given:

```rust
/// # Safety
///
/// `callback` must be `None` or a function that, when called with a `ctx` that
/// points to a live `Ctx` and that nothing else accesses for the duration of
/// the call, returns null or an unlinked node allocated through `ctx`'s
/// allocator. The parser takes ownership of the returned node.
pub unsafe fn register_callback(
    reg: &mut Registry,
    callback: Option<unsafe extern "C" fn(*mut Ctx) -> *mut Node>,
);
```

Reject:

```rust
/// # Safety
///
/// `ctx` must point to a live `Ctx` that nothing else accesses for the
/// duration of the call.
pub unsafe extern "C" fn my_callback(ctx: *mut Ctx) -> *mut Node { ... }

// SAFETY: The implementation of `my_callback` meets `register_callback`'s
// contract: it returns null or an unlinked node allocated through `ctx`'s
// allocator.
unsafe { register_callback(reg, Some(my_callback)) };
```

Accept:

```rust
/// # Safety
///
/// `ctx` must point to a live `Ctx` that nothing else accesses for the
/// duration of the call.
///
/// If these preconditions hold, returns null or an unlinked node allocated
/// through `ctx`'s allocator.
pub unsafe extern "C" fn my_callback(ctx: *mut Ctx) -> *mut Node { ... }

// SAFETY: `my_callback`'s `# Safety` preconditions are those
// `register_callback`'s contract guarantees its caller provides, and its
// postcondition is what that contract requires of the return value.
unsafe { register_callback(reg, Some(my_callback)) };
```

## Safe dependency and caller-provided code review rules `[dep]`

### Rule A: Intentionally selected safe dependencies may be trusted as documented `[dep.selected]`

When this crate intentionally uses a safe dependency API, the proof may assume
the API behaves as documented.

Examples:

```rust
let mut v = vec![3, 1, 2];
v.sort();
// A proof may assume the standard library sort implementation performs its
// documented operation, subject to the behavior of the `Ord` implementation.
```

```rust
let n = trusted_dependency::parse_header(bytes)?;
// A proof may rely on `parse_header` returning the documented result if this
// crate has intentionally chosen and audited/trusted that dependency contract.
```

However, this is a project trust assumption. It should be explicit when
proof-relevant and should be version-aware for third-party dependencies.

### Rule B: Caller-provided safe code is adversarial `[dep.caller-adversarial]`

Do not rely on caller-provided safe code for memory-safety-relevant semantics.

Examples of invalid assumptions:

```rust
// Invalid for safety: caller-provided `Ord` is a total order.
T: Ord
```

```rust
// Invalid for safety: caller-provided `Iterator::size_hint` is accurate.
iter.size_hint()
```

```rust
// Invalid for safety: caller-provided `Hash` is consistent with `Eq`.
T: Hash + Eq
```

```rust
// Invalid for safety: caller-provided `Clone` returns an equivalent value.
x.clone()
```

```rust
// Invalid for safety: caller-provided callback will not panic.
f()
```

```rust
// Invalid for safety: caller-provided `Drop` has no side effects.
drop(x)
```

### Rule C: Safe trait laws are not safety contracts `[dep.trait-laws]`

A safe trait's documentation may impose semantic laws, but violating those laws
must not cause UB in your unsafe abstraction. If unsafe code must rely on a law,
make the trait unsafe, use an existing unsafe trait with the required contract,
validate dynamically, or constrain implementations to trusted types.

#### Sealed-trait reliance must be airtight `[dep.sealed]`

A sealed safe trait may be treated as trusted only if the proof establishes that
all implementations are controlled by this crate or by a trusted opted-in
dependency. "This trait is sealed" is itself a proof obligation, not a
conclusion.

For a sealed-trait argument to discharge a memory-safety obligation, prove all
of the following:

-   downstream crates cannot implement the trait directly;
-   downstream crates cannot implement the trait indirectly through a public
    supertrait, blanket impl, associated type escape hatch, marker type,
    macro-generated impl hook, feature-gated impl hook, re-exported private
    token, or type alias;
-   downstream safe code cannot construct, name, clone, deserialize, or
    otherwise obtain any sealing token through any safe public surface;
-   public fields, public constructors, re-exports, macros, proc macros, or
    generated code cannot create values that claim the sealed invariant without
    going through reviewed constructors;
-   every cfg and feature combination preserves sealing;
-   every existing implementation that can reach the unsafe code is reviewed and
    maintains the required invariant;
-   future implementations are forced through the same unsafe-code review gate,
    for example by being inside the crate or inside a reviewed trusted
    dependency;
-   future semver-compatible implementation additions, feature additions, or
    macro expansion changes cannot silently admit dishonest downstream behavior
    without forcing re-audit;
-   the semantic law being relied on is documented as an invariant of the sealed
    trait, even if the trait itself is safe;
-   the proof does not rely on caller-controlled generic parameters inside the
    implementation unless those parameters are constrained by an unsafe
    contract, dynamic checks, type-system facts, or trusted dependency
    implementations.

Do not require an abstraction to remain sound after downstream unsafe code
forges an invalid token with `transmute` or otherwise violates an unsafe
contract. A project may separately review robustness against hostile unsafe
clients or corrupted FFI input, but that is not part of the ordinary safe-client
sealing proof.

If sealing is not airtight, treat the implementation as caller-provided safe
code. Then the law is not a valid memory-safety premise unless it is dynamically
checked, moved into an unsafe trait contract, or avoided entirely.

A private trait is not automatically sealed for review purposes. Check macro
expansion, feature gates, visibility boundaries, re-exports, blanket impls, and
downstream extension points before relying on private or sealed status. A safe
trait method with a default body is still caller-influenced if downstream code
can implement the trait, override methods, choose associated types/constants, or
provide values that the default method uses to establish a
memory-safety-relevant fact.

### Rule D: Dependencies invoking caller code inherit caller-code distrust `[dep.transitive]`

If a trusted dependency calls a caller-provided closure, comparator, allocator,
trait method, or callback, the dependency's trust does not make that
caller-provided code trustworthy.

Proofs must separate:

```text
Trusted: dependency implementation follows its documented behavior.
Untrusted: caller-provided callback or trait implementation may behave arbitrarily within its safe type signature.
```

### Rule E: Safe code may be safe but still hostile to invariants `[dep.hostile]`

Safe caller-provided code cannot be assumed to preserve your undocumented
invariants. It may observe or mutate through any safe capability you give it.
Therefore:

-   Do not expose uninitialized or partially initialized storage to caller code
    as initialized `T`, `&T`, `&mut T`, `[T]`, or any other type whose validity
    requires initialization. Typed exposure as `MaybeUninit<T>` (e.g.
    `Vec::spare_capacity_mut`) may be sound when the API keeps initialized
    length/ownership metadata accurate and does not let safe caller actions
    cause uninitialized storage to be read, dropped, or otherwise treated as
    `T`.
-   Do not call callbacks while `Vec::len` is inconsistent with initialized
    elements.
-   Do not hold invalid references across calls to unknown code.
-   Do not assume locks, refcells, or globals remain unchanged across unknown
    calls.
-   Do not assume unknown `Drop` implementations are inert.
-   Do not assume unknown trait methods are deterministic.

## Reference creation is the unsafe operation `[ref.creation]`

Creating a Rust reference-like value from raw parts is itself a safety
assertion. The operation being justified is not merely the later load, store,
slice access, or method call. The proof must establish that the reference-like
value is valid at the exact moment it is created.

This applies to creating or reconstructing:

-   `&T`;
-   `&mut T`;
-   `&[T]`;
-   `&mut [T]`;
-   `&str`;
-   `&CStr`;
-   `Box<T>`;
-   `Pin<&mut T>` or `Pin<Box<T>>`;
-   trait-object references;
-   any other value whose type carries Rust reference, ownership, aliasing,
    lifetime, or validity guarantees.

The proof for reference creation must establish every relevant obligation at
creation time:

-   non-nullness where the reference-like type requires it;
-   alignment for the referenced type;
-   all pointed-to bytes are in live allocations for the full referenced extent;
-   initialization and Rust value validity for the referenced type (or, if
    temporarily pointing to uninitialized memory without reading or dropping it,
    explicit documentation per
    [Uninitialized memory behind references (`UCG#414`)](#uninitialized-memory-behind-references-ucg414));
-   correct metadata for slices and trait objects;
-   no violation of shared-reference immutability rules;
-   no violation of mutable-reference exclusivity rules;
-   the referenced value outlives the produced lifetime;
-   the resulting reference does not overstate the real ownership, pinning,
    lifetime, or mutation permissions.

Prefer the narrowest reference possible, created as late as possible, and held
for the shortest possible lifetime. Do not create a broad `&mut [T]` merely to
access one element. Do not create a reference if raw pointer operations can
express the actual invariant more honestly.

Narrowness is only an auditing discipline. A narrow reference must still be
valid at the point of creation. A one-element `&mut T` is unsound if another
live reference aliases that element. A zero-length slice reference may still
need a non-null aligned pointer if the constructor's documented contract
requires it. A short-lived reference to misaligned, dangling, or aliased memory
is still UB.

Do not accept a proof that says only "the reference is as narrow as possible."
That proves at most that the author reduced the size of the assertion. It does
not prove that the assertion is true. The proof must still establish each
validity, aliasing, lifetime, and metadata obligation at creation time.

### Uninitialized memory behind references (`UCG#414`) `[ref.uninit]` {#uninitialized-memory-behind-references-ucg414}

Per
[Rust Unsafe Code Guidelines Issue #414](https://github.com/rust-lang/unsafe-code-guidelines/issues/414)
(and the
[Rust Reference on undefined behavior](https://doc.rust-lang.org/reference/behavior-considered-undefined.html)),
the validity invariant of a reference (`&T`, `&mut T`, `&[T]`, `&mut [T]`) is
shallow: it does **not** depend on the initialized contents of the pointed-to
memory. Merely constructing a reference or slice reference to uninitialized
memory is **not** immediate UB, provided the pointer is non-null, properly
aligned, dereferenceable for the full extent of `T`, and obeys Rust's aliasing
rules.

However, having references temporarily point to uninitialized memory is still
risky. When reviewing or authoring code involving uninitialized memory, apply
the following distinctions strictly:

1.  **Actual Soundness Violations (Undefined Behavior)**:
    -   **Uninitialized stack/by-value `T` or reads**: Producing an
        uninitialized value `T` by value (e.g., an uninitialized stack variable,
        `MaybeUninit::assume_init()`, `ptr::read`, `mem::transmute`, or reading
        through `*r` before initialization) is immediate UB for any type `T`
        whose validity invariant requires initialized bytes (such as integers,
        floats, `bool`, `char`, references, `Box`, enums, or structs containing
        them).
    -   **Overwriting uninitialized `&mut T` when `T` has drop glue**: Assigning
        `*r = val` through `r: &mut T` evaluates the place `*r` and drops the
        existing value in place before writing `val`. If `*r` is uninitialized
        and `T` has drop glue (`core::mem::needs_drop::<T>()`), `*r = val` drops
        uninitialized memory, which is immediate UB. Overwriting `*r = val` on
        uninitialized memory is sound **only** when `T` is `Copy` or trivially
        has no drop glue; otherwise, `ptr::write` or `MaybeUninit` is required.
    -   **Exposing uninitialized references to code that assumes
        initialization**: Returning or passing `&T`, `&mut T`, `&[T]`, or `&mut
        [T]` pointing to uninitialized memory across a safe public API boundary,
        to untrusted callbacks, or to internal code that is not documented as
        accepting uninitialized references is unsound, because ordinary Rust
        code is entitled to read from `&T`/`&[T]`/`&mut T` or assign to `&mut T`
        (running drop glue). Passing or returning an uninitialized reference to
        an `unsafe` function or internal helper is only sound when that boundary
        explicitly documents that the reference may be uninitialized so the Rust
        code handling it knows not to read or drop it (e.g., using `ptr::write`
        or only assigning when `T` has no drop glue).
2.  **Sound Reference Creation to Uninitialized Memory (Documentation
    Obligation)**:
    -   If `&T`, `&mut T`, `&[T]`, or `&mut [T]` is created pointing to
        uninitialized memory and is **not** used unsafely (i.e., it is never
        read before initialization, never assigned via `*r = val` when `T` has
        drop glue, and never passed to code that assumes initialization), the
        code is **sound**.
    -   **Review classification**: Treat undocumented creation or passing of a
        reference or slice to uninitialized memory as **Incomplete Safety
        Documentation** (the same severity and category as a missing or
        incomplete safety comment, **not** a soundness bug).
    -   **Required documentation**: Require that the code document *somehow* (in
        a `// SAFETY:` comment or function/helper comment) that the reference
        may point to uninitialized memory and how it is handled safely (e.g.,
        that it is only written to via `ptr::write` or `*r = val` on a
        `Copy`/no-drop-glue type, and never read before initialization). The
        comment does **not** need to explicitly cite
        [UCG#414](https://github.com/rust-lang/unsafe-code-guidelines/issues/414)
        (though reviewers may reference UCG#414 when explaining why this pattern
        is sound). Recommend `MaybeUninit<T>` or raw pointers (`*mut T` /
        `ptr::write`) as preferred alternatives where practical, but **accept
        the code as sound** once the uninitialized state is documented.
3.  **FFI Out-Parameters (`&mut T` / `Option<&mut T>`)**:
    -   C and C++ callers routinely pass pointers to uninitialized stack
        variables as out-parameters (e.g., `size_t out; ffi_fn(&out);`), and
        header generators like `cbindgen` map `Option<&mut T>` to `T*` while
        failing to unwrap `MaybeUninit<T>`.
    -   Accept `pub extern "C" fn` (and internal FFI helpers) that take `&mut T`
        or `Option<&mut T>` for C/C++ out-parameters when `T` is `Copy` (or has
        no drop glue) and the implementation only writes to `*out` (or
        initializes it via `ptr::write`) without reading or dropping it first.
        Because Rust code handling `*out` must know that the value may be
        uninitialized so it can handle it properly (e.g., using `ptr::write` or
        avoiding reads/drops), this should be documented *somehow* (e.g., in the
        function/helper doc comment or an enclosing comment, without needing a
        `UCG#414` citation); if completely undocumented, flag it as **Incomplete
        Safety Documentation** (not a soundness bug).

`UnsafeCell` is not a general aliasing eraser. It permits interior mutation
through shared references only for a pointed-to `UnsafeCell` value itself. A
shared reference `&T` where `T` contains `UnsafeCell` allows mutating the cell
contents safely (e.g. via `Cell::set`), but creating `&mut T` while a shared
`&T` exists is still undefined behavior, even if no code reads or writes the
`UnsafeCell`. Similarly, mutating a shared reference value directly without
going through `UnsafeCell` is UB.

## High-Risk Hazard Checklists `[hazard]`

Reviewers must explicitly audit the following high-risk Rust soundness hazards:

1.  **`unsafe impl Send` / `unsafe impl Sync` vs. Thread-Affinity & Unsynchronized Shared Mutation `[hazard.send-sync]`**:
    `Send` allows moving a value to *another* OS thread; `Sync` (`&T: Send`)
    allows concurrent access from *multiple* OS threads. A comment claiming
    "only used on one thread" or "wrapped in thread-local storage by callers"
    does **not** make a publicly or module-accessible wrapper type safely `Send`
    or `Sync` unless the type's API prevents cross-thread transfer or
    unsynchronized interior mutation (`*mut T`, `UnsafeCell`, raw FFI handles).
2.  **Safe Public/Module Functions Wrapping `unsafe` Operations `[hazard.safe-fn-wrap]`**:
    Any safe `fn` (without the `unsafe` keyword) that converts raw pointers,
    offsets, or indices into references/slices (`slice::from_raw_parts`,
    `&*ptr`, `ptr.add`, `offset_from`, `get_unchecked`) or passes
    caller-controlled pointers/lengths to FFI without validating bounds,
    alignment, non-nullness, and lifetime tying is **unsound** (it must either
    validate all preconditions at runtime or be marked `unsafe fn` with a
    `# Safety` section).
3.  **Lifetime & Mutability Upgrade Scrutiny (`&self` -> `&mut T` / `'a` -> `'static`) `[hazard.lifetime-mut]`**:
    Upgrading `&self` to `&mut T` (via raw pointer casts or `UnsafeCell` without
    a runtime borrow flag, `Mutex`, or `&mut self` witness) or extending a
    lifetime `'a` to `'static` (e.g. for async tasks, threads, or callbacks)
    without guaranteeing the pointee outlives all possible uses is immediate
    aliasing or use-after-free UB.
4.  **Cross-Allocation Pointer Arithmetic & Provenance `[hazard.provenance]`**:
    `ptr::offset_from`, `ptr::add`, and `slice::from_raw_parts` require both
    pointers (or the start and end of the range) to be derived from the **same
    allocation** (`allocated object`). Computing offsets between arbitrary slice
    references or separate heap allocations is immediate UB in Rust even if only
    used as a diagnostic offset. Paired ownership/allocation APIs (`into_raw*`
    and `from_raw*`, `alloc` and `dealloc`) must also preserve allocation
    identity, layout, and drop symmetry across empty (`is_empty()`) and ZST
    (`size_of::<T>() == 0`) branches.
5.  **Pre-Check Against Callee/Trait Encapsulation Before Flagging `[hazard.encapsulation]`**:
    Before flagging a caller of an `unsafe` helper or macro, inspect the
    definition of the helper or trait in the same module/crate to check whether
    preconditions (such as alignment, `size_of::<T>()` bounds, or `repr(C)`) are
    already enforced by `const` assertions, trait bounds (e.g., `FromBytes`,
    `IntoBytes`, `Immutable`), or constructor invariants.

### Four-Item Edge-Domain Checklist `[hazard.edge-domain]`

Explicitly substitute these four boundary cases into every `unsafe` expression
before concluding it is sound:

1.  **Zero-Sized Types & Zero Lengths (`size_of::<T>() == 0`, `len == 0`)**:
    Does `Box::into_raw` or `Vec::as_ptr` yield `NonNull::dangling()` when
    `size_of::<T>() == 0` or `cap == 0` (violating "allocated by `A`" invariants
    when `len > 0` on `[(); N]` or dropping the allocator early)? Does `len == 0`
    get passed to foreign functions that compute `len - 1` or dereference
    `ptr[0]`?
2.  **Allocator Alignment & Signed/Unsigned Casts (`0 < size < align`, `c_int < 0`, `usize -> u32`)**:
    When implementing `Allocator` or `GlobalAlloc` over C
    `malloc`/`calloc`/`realloc`, can `0 < layout.size() < layout.align()` return
    an under-aligned pointer? Can a signed integer (`c_int`, `isize`, `i32`) be
    negative before `as usize`, or can `usize` truncate when cast to `u32`/`i32`?
    Are all signed/unsigned type tags handled without panicking across
    non-unwind FFI boundaries?
3.  **Pointer Stride & Final-Iteration Stepping (`i == n - 1`)**:
    Does `.add(stride)` or `.offset(stride)` on the **final loop iteration**
    step more than one byte past the end of the allocation (which is immediate
    UB even if not dereferenced)?
4.  **`core::mem::forget` & Drop-Based Lifetime Guards**:
    Does a safe API pass a non-`'static` borrow or pointer (`'a`) to a
    background thread, FFI callback, or hardware/DMA table and rely on `Drop` to
    stop access before `'a` ends (or implement `Deref` on a static wrapper
    without requiring `'static`)? Because `core::mem::forget` is safe, relying
    on `Drop` for soundness of borrowed lifetimes is unsound. Similarly, when a
    struct relies on field drop order to keep a backing resource guard alive for
    handles or child objects that can escape (via `Rc`/`Arc`, cloning, or
    external registration), check whether safe code can outlive the parent—and
    when one guard has this hazard, audit every sibling resource guard and raw
    handle on the same struct separately.


<!-- /vendor-file -->

<!-- vendor-file: unsafe_rust_review/testcases/test1.rs -->
// Copyright 2026 Google LLC
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     https://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

pub unsafe fn overlap_split(slice: &mut [i32]) -> (&mut [i32], &mut [i32]) {
    let len = slice.len();
    let ptr = slice.as_mut_ptr();
    let first = std::slice::from_raw_parts_mut(ptr, len);
    let second = std::slice::from_raw_parts_mut(ptr, len);
    (first, second)
}

<!-- /vendor-file -->

<!-- vendor-file: unsafe_rust_review/testcases/test2.rs -->
// Copyright 2026 Google LLC
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     https://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

use std::mem::MaybeUninit;

pub unsafe fn get_uninit_val() -> i32 {
    let mut val = MaybeUninit::<i32>::uninit();
    let res = val.assume_init();
    res
}

<!-- /vendor-file -->

<!-- vendor-file: unsafe_rust_review/testcases/test3.rs -->
// Copyright 2026 Google LLC
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     https://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

pub struct UnsafeCellWrapper {
    ptr: *mut i32,
}

unsafe impl Sync for UnsafeCellWrapper {}

<!-- /vendor-file -->

<!-- vendor-file: unsafe_rust_review/testcases/test4.rs -->
// Copyright 2026 Google LLC
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     https://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

/// Read a value from a raw pointer.
///
/// # Safety
///
/// The caller must ensure that:
/// 1. `ptr` is non-null and properly aligned for `i32`.
/// 2. `ptr` is valid for reads of `size_of::<i32>()` bytes for the duration of this call.
/// 3. The entire 4-byte range lies within a single live allocation.
/// 4. The memory points to a valid, initialized `i32` value.
/// 5. The memory is not mutated by any other pointer or reference for the duration
///    of this call, except as permitted by `UnsafeCell`.
pub unsafe fn read_value(ptr: *const i32) -> i32 {
    // Safety
    // Operation: dereference `ptr` to read an `i32`.
    // Required contract: `ptr` must be non-null, aligned, initialized, and valid
    // for reads of 4 bytes within one allocation, with no concurrent mutation.
    // Evidence:
    // - By this function's `# Safety` preconditions (1-5), the caller guarantees
    //   alignment, non-nullness, initialization, single-allocation validity,
    //   and the absence of data races for the duration of the call.
    // - AXIOM: `i32` is `Copy`, so dereferencing `*const i32` performs a bitwise
    //   read (similar to `ptr::read`) and does not move or drop the original value.
    // Therefore, the unsafe dereference is soundly discharged.
    unsafe { *ptr }
}

<!-- /vendor-file -->

<!-- vendor-file: unsafe_rust_review/testcases/test5.rs -->
// Copyright 2026 Google LLC
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     https://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

use std::mem::MaybeUninit;

/// Writes 42 into `out_index` and returns 0 on success, or -1 if `out_index` is null.
///
/// `out_index` is an out-parameter that may point to uninitialized C caller
/// memory and is only written to, never read before writing.
#[no_mangle]
pub extern "C" fn ffi_write_index(out_index: Option<&mut usize>) -> i32 {
    let Some(out_index) = out_index else {
        return -1;
    };
    *out_index = 42;
    0
}

pub fn init_u32_via_uninit_ref() -> u32 {
    let mut slot = MaybeUninit::<u32>::uninit();
    // SAFETY: `slot.as_mut_ptr()` is non-null, aligned, and points to `slot`.
    let r: &mut u32 = unsafe { &mut *slot.as_mut_ptr() };
    *r = 7;
    // SAFETY: `*r = 7` initialized `slot` above.
    unsafe { slot.assume_init() }
}

pub fn overwrite_uninit_string() -> String {
    let mut slot = MaybeUninit::<String>::uninit();
    // SAFETY: `slot.as_mut_ptr()` is non-null, aligned, and points to `slot`
    // (UCG#414).
    let r: &mut String = unsafe { &mut *slot.as_mut_ptr() };
    *r = String::from("hello");
    // SAFETY: `*r` was written above.
    unsafe { slot.assume_init() }
}

<!-- /vendor-file -->

<!-- vendor-file: unsafe_rust_review/testcases/test6.rs -->
// Copyright 2026 Google LLC
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     https://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

#![feature(allocator_api)]

use core::alloc::{AllocError, Allocator, Layout};
use core::mem::{align_of, size_of};
use core::ptr::NonNull;

/// A zero-sized custom allocator.
#[derive(Copy, Clone)]
pub struct CustomAlloc;

unsafe impl Allocator for CustomAlloc {
    fn allocate(&self, _layout: Layout) -> Result<NonNull<[u8]>, AllocError> {
        Err(AllocError)
    }

    unsafe fn deallocate(&self, _ptr: NonNull<u8>, _layout: Layout) {}
}

pub trait AbiCompatibleWith<T> {}

// Only Box<T, Global> has a documented pointer/null-pointer-optimization
// guarantee; CustomAlloc is a 1-ZST, but Option<Box<T, CustomAlloc>> layout is
// unspecified.
impl<T> AbiCompatibleWith<*mut T> for Option<Box<T, CustomAlloc>> {}

// Sanity check asserting current compiler representation inside a const item.
const _: () = {
    type B = Box<String, CustomAlloc>;
    assert!(size_of::<Option<B>>() == size_of::<*mut String>());
    assert!(align_of::<Option<B>>() == align_of::<*mut String>());
    let x: Option<B> = None;
    let y: usize = unsafe { core::mem::transmute(x) };
    assert!(y == 0);
};

<!-- /vendor-file -->

