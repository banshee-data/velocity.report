# GitHub Actions configuration and credential rotation

Repository maintainers manage Actions settings for `banshee-data/velocity.report`.
The [Variables tab](https://github.com/banshee-data/velocity.report/settings/variables/actions)
holds the capture policy source and revision. The
[Secrets tab](https://github.com/banshee-data/velocity.report/settings/secrets/actions)
holds the values that workflows read through the `secrets` context. The tables below describe
what the checked-in workflows consume.

## Set up the capture policy snapshot

1. Ask the LiDAR policy custodian for the current snapshot approved for hosted PR runners.
   At one reviewed commit, it must contain the approved cohort manifest at
   [`config/cohorts/cohort-manifest.json`](../../../config/cohorts/cohort-manifest.json) and the
   complete frozen-split registry under `annotations/splits/`. The manifest in the application
   checkout already assigns `kirk0.pcapng` by content digest. The checkout lacks the registry,
   so a commit from the application branch alone will fail setup.
2. Confirm that the snapshot is readable with the workflow's built-in GitHub token. The
   [checkout step](../../../.github/actions/setup-capture-policy/action.yml) uses that token
   and supplies no separate credentials. A public repository containing material approved for
   public release works with this setup. If the registry must stay private, the workflow needs
   a trusted runner or policy distribution path with authorised read access before these jobs
   can use it. Keep sealed evidence and restricted split material in custody.
3. Open **Settings → Secrets and variables → Actions → Variables** on the application
   repository. Add the following **repository variables** for the same snapshot.

   | Name                         | Value to enter                                                                        |
   | ---------------------------- | ------------------------------------------------------------------------------------- |
   | `VELOCITY_POLICY_REPOSITORY` | GitHub repository slug in `OWNER/REPO` form, copied from the snapshot repository URL. |
   | `VELOCITY_POLICY_COMMIT`     | Full lowercase 40-character SHA of the reviewed snapshot commit in that repository.   |

   Use the commit page's **Copy full SHA** control, or run `git rev-parse HEAD` from the
   snapshot checkout after confirming it is on the approved revision. The values identify
   repository content. Use the actual slug and SHA supplied by the policy custodian.

4. Rerun the failed Perf A/B, Capture Perf Baseline and Static build CI jobs. Check that
   **Set up capture eligibility** completes, the expected capture results are produced,
   and each job uploads `capture-use-ledger`. An eligibility refusal after setup means the
   selected capture or window still needs investigation under the approved policy.

The action sets `VELOCITY_COHORT_MANIFEST`, `VELOCITY_ANNOTATION_ROOT` and
`VELOCITY_ELIGIBILITY_DB` inside each job. It migrates a fresh SQLite ledger and retains it
as a workflow artifact. The nightly performance workflow uses the same setup. Before making a
snapshot available to hosted PR runners, confirm that the policy inputs and resulting audit
metadata can be shared with people who can access the runs and artifacts.

### Maintain the snapshot

When the cohort manifest or frozen-split registry changes, the policy custodian reviews a new
snapshot and the repository maintainer updates the pin. Update the repository variable too if
the snapshot moves. Record the approved SHA and review reference, then rerun the affected
checks. Keep prior commits available for interpreting past use records. Roll back to an older
pin only if the custodian confirms it still covers every active holdout.

If setup still fails, check the error against the relevant input.

| Symptom                                  | What to check                                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Configure both policy variables          | The values are on the application repository's **Variables** tab, and the SHA is full-length lowercase. |
| Checkout fails                           | The commit exists in the named repository and the workflow token can read it.                           |
| Checkout passes, then setup exits        | Both required paths exist at the pinned commit and the manifest is nonempty.                            |
| Setup passes, then the evaluator refuses | Check the capture SHA, cohort assignment, registry and ledger result in the refusal and job artifact.   |

See the [eligibility guide](../../lidar/operations/labelling-workspace.md) and the
[perimeter audit](../../lidar/operations/qualification-perimeter-audit.md).

## Actions secrets

| Name                               | Source and expected value                                                                                                                        | Where it is used                                                               |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `CODECOV_TOKEN`                    | Upload token from the Codecov settings for this repository.                                                                                      | Go, web and nightly coverage uploads.                                          |
| `MACOS_CERTIFICATE`                | Password-protected Developer ID Application `.p12` export containing the certificate and private key, base64-encoded.                            | macOS release DMG signing, paired with `MACOS_CERTIFICATE_PASSWORD`.           |
| `MACOS_CERTIFICATE_PASSWORD`       | Password used to export that exact `.p12` file.                                                                                                  | Imports the certificate and key into the temporary build keychain.             |
| `NOTARY_KEY`                       | Complete App Store Connect team API key `.p8` contents, including header, footer and line breaks.                                                | Apple notarisation of the signed DMG.                                          |
| `NOTARY_KEY_ID`                    | App Store Connect key ID for that `.p8` file.                                                                                                    | Apple notarisation authentication.                                             |
| `NOTARY_ISSUER`                    | Issuer UUID for the App Store Connect team that issued the key.                                                                                  | Apple notarisation authentication.                                             |
| `VELOCITY_EXPERIMENTAL_GOOGLE_3D`  | Set to `1` to enable the optional Google 3D scenery build. Omit it to leave the feature off. The workflow stores this toggle in the Secrets tab. | Public site Pages build.                                                       |
| `VELOCITY_GOOGLE_MAPS_BROWSER_KEY` | Browser API key from the approved Google Cloud project, restricted to the Map Tiles API and the deployed site's approved HTTP referrers.         | Optional public site scenery. The build embeds this key in the generated site. |

GitHub issues `GITHUB_TOKEN` for each job and expires it automatically. Review the affected
workflow's `permissions` and repository Actions settings if an operation fails with a permissions
error. Pages also uses GitHub-issued OIDC credentials through `id-token: write`. Neither
credential requires an operator-entered value.

## Rotate and verify

Record the owner, provider, scope, expiry where applicable, and date of the last successful
verification in the operator's credential inventory. Keep credential values in the authorised
secret store. Rotate before provider expiry and when access, ownership or permitted scope
changes. For suspected exposure, revoke the affected credential promptly, then replace it
and review provider activity. For planned rotation, verify the new credential before retiring
the old one where the provider supports overlap.

- **Codecov.** Issue or regenerate the repository upload token in Codecov and update
  `CODECOV_TOKEN`. Run the affected coverage workflows and confirm the flagged uploads reach
  the expected Codecov repository. Revoke the old token if the provider kept it active.
  [Coverage setup](../../COVERAGE.md)
- **Developer ID.** Renew or replace the certificate before its expiry. Export the new
  certificate and key as a password-protected `.p12` and replace both certificate secrets
  before starting a release run. Dispatch macOS CI and confirm signing, notarisation, stapling
  and signature verification succeed. Download the signed DMG artifact to validate the
  release path. Follow Apple's certificate guidance before retiring the previous signing
  identity, particularly if there are still supported releases signed with it.
  [Release procedure](distribution-packaging.md#macos-visualiser-dmg-distribution)
- **Apple notarisation.** Create a replacement team API key with access to notarisation.
  Download the new `.p8`, then update the key and matching ID together. Update the issuer
  UUID if the team changes. Verify the signed DMG through the manual macOS workflow, then
  revoke the old key in App Store Connect. Keep all five Apple values configured for signed
  CI releases. A partial set fails the job, and a completely absent set yields an unsigned DMG.
  [macOS workflow](../../../.github/workflows/mac-ci.yml)
- **Google Maps.** Create the replacement browser key with the same approved API and referrer
  restrictions. Replace the Pages build secret, redeploy and activate the scenery layer from
  the deployed origin. Check API errors, quota and billing before disabling the old key.
  When retiring the feature, remove the toggle and rebuild and deploy the site before revoking
  the unused key. [Scenery setup and quotas](../../ui/google-3d-scenery.md#configuration-and-quotas)

The optional experiment harness publisher keeps its GitHub App private key on the worker.
It mints short-lived installation tokens there. For a planned key rotation, replace the key
on the worker, verify the publisher can authenticate and run its publication path, then
remove the old private key in GitHub App settings.
[Harness deployment](../../../deploy/harness/README.md)
