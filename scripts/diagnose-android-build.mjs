#!/usr/bin/env node
/**
 * Minlu Studio Android build log diagnostician.
 * Reads a Gradle/Expo build log and writes a Markdown report.
 * No network access and no third-party dependencies.
 */
const fs = require("node:fs");

const input = process.argv[2] || "build.log";
const output = process.argv[3] || "build-diagnostics.md";

if (!fs.existsSync(input)) {
  console.error("Build log not found: " + input);
  process.exit(2);
}

const log = fs.readFileSync(input, "utf8");
const lines = log.split(/\r?\n/);
const rules = [
  {
    id: "expo-publication-version",
    test: /Field 'version' is required.*Publication|publication\.version.*missing/i,
    title: "Expo Android autolinking publication is missing a version",
    cause: "An Expo native module is exposing incomplete publication metadata to Expo autolinking.",
    fix: "Inspect the module named immediately before the failing publication path in the autolinking JSON. Align that package with the installed Expo SDK using npx expo install <package>. Do not patch generated android/settings.gradle because prebuild recreates it.",
    historical: true
  },
  {
    id: "legacy-expo-file-system",
    test: /Plugin with id ['"]maven['"] not found|project ':expo-file-system'.*does not specify.*compileSdk|Autolinking is not set up in settings\.gradle/i,
    title: "Expo native module is outdated or Android autolinking is incomplete",
    cause: "The build log shows the legacy Maven plugin error in expo-file-system and/or Expo modules not being registered through settings.gradle. These errors commonly indicate that the installed native package version does not match the Expo SDK or that prebuild did not generate the expected autolinking setup.",
    fix: "Install the SDK-compatible expo-file-system with npx expo install expo-file-system, run npx expo install --check, then regenerate the Android project with npx expo prebuild --clean --platform android. Inspect the generated settings.gradle only after confirming package compatibility."
  },
  {
    id: "expo-sdk-package-mismatch",
    test: /Expected package.*expo|Unsatisfied version.*expo|does not satisfy.*expo|ERESOLVE.*peer/i,
    title: "Expo SDK package-version mismatch",
    cause: "One or more Expo/React Native packages may not match the project's Expo SDK.",
    fix: "Run npx expo install --check and then npx expo install --fix. Review package.json changes before committing."
  },
  {
    id: "android-sdk-missing",
    test: /SDK location not found|ANDROID_HOME.*not set|failed to find target.*android/i,
    title: "Android SDK is unavailable",
    cause: "The runner cannot locate the Android SDK or the requested platform.",
    fix: "Use a GitHub-hosted Ubuntu runner with Android SDK support, and confirm the required compile/target SDK is installed."
  },
  {
    id: "java-version",
    test: /Unsupported class file major version|requires Java [0-9]+|invalid source release|JAVA_HOME is set to an invalid directory/i,
    title: "Java toolchain mismatch",
    cause: "The Java version used by Gradle is incompatible with the Android Gradle Plugin or project configuration.",
    fix: "Check the Gradle and Android Gradle Plugin compatibility matrix, then set actions/setup-java to the required JDK version."
  },
  {
    id: "gradle-dependency-resolution",
    test: /Could not resolve all files|Could not find .*\.(aar|jar)|Could not resolve .*|PKIX path building failed/i,
    title: "Gradle dependency resolution failed",
    cause: "A Maven dependency could not be downloaded or resolved.",
    fix: "Inspect the first Could not resolve entry, verify repository declarations and dependency coordinates, and retry only after confirming the cause."
  },
  {
    id: "typescript-or-bundle",
    test: /TypeScript error|Unable to resolve module|Metro.*error|SyntaxError:|TransformError/i,
    title: "JavaScript/TypeScript bundling error",
    cause: "A source import, type, or syntax issue prevented the app bundle from being generated.",
    fix: "Use the first source-file path and line number in the log. Correct the source rather than editing generated Android files."
  },
  {
    id: "kotlin-compilation",
    test: /e: .*\.kt:|Kotlin compilation error|Compilation error\. See log for more details/i,
    title: "Kotlin native compilation error",
    cause: "A native Android module failed to compile.",
    fix: "Use the Kotlin file and line number shown in the earliest compiler error. Check whether the native module version supports the project's Expo and React Native versions."
  }
];

const found = rules.filter(rule => rule.test.test(log));
const errorLines = lines
  .map((line, index) => ({ line: index + 1, text: line.trim() }))
  .filter(item => /\b(error|failed|failure|exception)\b|What went wrong:|^e: /i.test(item.text))
  .slice(-40);

const report = [
  "# Minlu Studio Android Build Diagnostics",
  "",
  "- Generated: " + new Date().toISOString(),
  "- Input log: " + input,
  "- Result: " + (found.length ? "Potential known issue(s) detected" : "No known signature matched"),
  "",
  "## Findings",
  "",
  ...(found.length ? found.map((rule, index) => [
    "### " + (index + 1) + ". " + rule.title,
    "- Rule: " + rule.id,
    "- Cause: " + rule.cause,
    "- Suggested next step: " + rule.fix,
    rule.historical ? "- Note: This signature was observed in an earlier Minlu Studio build." : ""
  ].filter(Boolean).join("\n")) : [
    "No predefined signature matched this log. Review the first Gradle task that failed and the earliest error above the final BUILD FAILED line."
  ]),
  "",
  "## Error and failure lines",
  "",
  ...(errorLines.length ? errorLines.map(item => "- Line " + item.line + ": " + item.text.replace(/\`/g, "'")) : ["- No matching error lines were found."]),
  "",
  "## Safety notes",
  "",
  "- This report suggests likely causes; it does not modify source files or claim that a fix has been applied.",
  "- Fix the earliest root-cause error first. Later errors may be consequences.",
  "- Generated android/ files are recreated by Expo prebuild; make durable fixes in app configuration or package versions.",
  "- Never add passwords, signing keys, access tokens, or other secrets to build logs or reports.",
  ""
].join("\n");

fs.writeFileSync(output, report, "utf8");
console.log("Wrote diagnostics report: " + output);
if (found.length) console.log("Matched rules: " + found.map(rule => rule.id).join(", "));
