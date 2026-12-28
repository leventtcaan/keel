plugins {
    java
    alias(libs.plugins.spring.boot)
}

group = "app.keel"

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(libs.versions.java.get())
    }
}

repositories {
    mavenCentral()
}

dependencies {
    // BOMs pin every transitive version; nothing below declares its own.
    implementation(platform(libs.spring.boot.bom))
    implementation(platform(libs.spring.modulith.bom))

    implementation(libs.spring.boot.starter)
    implementation(libs.spring.modulith.starter.core)
    // Persistence (ADR-005, ADR-023): Spring Data JDBC, Flyway migrations, the PostgreSQL driver, and Modulith's
    // event publication registry on the same database (its table comes from a migration, not auto-created).
    // The HTTP API (ADR-024) and its shared error model and request log (K-215).
    implementation(libs.spring.boot.starter.webmvc)
    // Sign in with Apple and our own session tokens (K-203, ADR-011).
    implementation(libs.spring.boot.starter.security)
    implementation(libs.spring.boot.starter.oauth2.resource.server)
    implementation(libs.spring.boot.starter.data.jdbc)
    implementation(libs.spring.boot.starter.flyway)
    implementation(libs.spring.modulith.starter.jdbc)
    runtimeOnly(libs.flyway.database.postgresql)
    runtimeOnly(libs.postgresql)

    testImplementation(libs.spring.boot.starter.test)
    testImplementation(libs.spring.modulith.starter.test)
    testImplementation(libs.snakeyaml)
    // Engine purity rules (ADR-003). Version from the Spring Modulith BOM, which already uses ArchUnit.
    testImplementation(libs.archunit)
    // Property-based tests for pure engine functions (skill property-based-testing, K-103).
    testImplementation(libs.jqwik)
    // Integration tests run against a real PostgreSQL in a container, the same image as docker compose (ADR-020).
    testImplementation(libs.spring.boot.starter.webmvc.test)
    testImplementation(libs.spring.boot.starter.security.test)
    testImplementation(libs.spring.boot.testcontainers)
    testImplementation(libs.testcontainers.postgresql)
    testImplementation(libs.testcontainers.junit.jupiter)
    testRuntimeOnly(libs.junit.platform.launcher)
}

// The engine's parameters ship with the application (ADR-026): data/parameters/*.yaml on the classpath under
// data/parameters/, loaded once by EngineParametersConfiguration. The repository files stay the only source.
tasks.processResources {
    from("../data/parameters") {
        into("data/parameters")
    }
    // The exercise catalog (K-210): one move per file, loaded and checked by the training module.
    from("../data/exercises") {
        exclude("media/**") // prompt template and poses for the form images: tooling, not catalog
        into("data/exercises")
    }
    // The program templates (K-211), checked against the catalog as they load.
    from("../data/programs") {
        into("data/programs")
    }
    // Its two closed vocabularies, muscles (with regions) and setup fields (K-219), and what a kit short of a full gym has (K-1583).
    from(files("../data/muscles.yaml", "../data/exercise-setup.yaml", "../data/program-kits.yaml")) {
        into("data")
    }
    // The coach's instructions and the replies it may never give (K-505), and the phrases no text may carry (U4, U6,
    // person names — the app reads the same file).
    from("../data/coach") {
        into("data/coach")
    }
    // The Turkish dishes and household measures (K-1213): read by the nutrition module.
    from("../data/food") {
        into("data/food")
    }
    // The words a caught error's message may keep (ADR-230 #4): the phone reads the same file.
    from("../data/telemetry") {
        into("data/telemetry")
    }
    // The wall's patterns and words (ADR-282): the only sentences a line can be.
    from("../data/wall") {
        into("data/wall")
    }
    from(files("../data/copy/forbidden-phrases.json")) {
        into("data/copy")
    }
}

// Integration tests start the same PostgreSQL image as compose.yaml, named once in the version catalog (K-202).
tasks.withType<Test>().configureEach {
    systemProperty("keel.postgres.image", "postgres:${libs.versions.postgres.image.get()}")
    // Tests read the repository's own files (parameters, catalog, copy, contract, research anchors, app assets). Declared
    // as inputs so a change there reruns them: otherwise Gradle calls the tests up to date after a data-only change.
    inputs.dir("../data").withPropertyName("repositoryData").withPathSensitivity(PathSensitivity.RELATIVE)
    inputs.file("../contracts/openapi.yaml").withPropertyName("contract").withPathSensitivity(PathSensitivity.RELATIVE)
    inputs.dir("../arastirma").withPropertyName("research").withPathSensitivity(PathSensitivity.RELATIVE)
    inputs.dir("../apps/mobile/assets").withPropertyName("appAssets").withPathSensitivity(PathSensitivity.RELATIVE)
    // The water-or-stall page's fixtures and published numbers (WaterOrStallParityTests).
    inputs.dir("../tools/water_or_stall").withPropertyName("waterOrStallFixtures").withPathSensitivity(PathSensitivity.RELATIVE)
    inputs.file("../docs/yasal/site/assets/water-or-stall/rules.json").withPropertyName("waterOrStallRules")
        .withPathSensitivity(PathSensitivity.RELATIVE)
}

// ADR-009: specification tests written before their task starts carry @Tag("pending").
// `test` (and therefore `build` and CI) excludes them; `pendingTest` runs only them.
tasks.test {
    useJUnitPlatform {
        excludeTags("pending", "food-quality")
    }
    // The database tests run only in CI (no Docker on the development Mac): a failure says expected and actual there,
    // not just the line. Test data only — fixtures, never a user's.
    testLogging {
        events("failed")
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
    }
}

// K-1581 (ADR-286 #5): the 50 searches and 30 barcodes, asked of a database with the public food releases in it (FoodQuality). A
// measurement, not part of build: .github/workflows/food-quality.yml makes that database and runs it; KEEL_DB_* name it.
tasks.register<Test>("foodQuality") {
    description = "Measures the food search and the barcode against the fixed lists; writes build/food-quality.md."
    group = "verification"
    testClassesDirs = sourceSets.test.get().output.classesDirs
    classpath = sourceSets.test.get().runtimeClasspath
    useJUnitPlatform {
        includeTags("food-quality")
    }
    // JUnit's class scan takes any name with the tag; Gradle's own up-to-date check would skip a second measurement.
    outputs.upToDateWhen { false }
    maxHeapSize = "3g"
    testLogging {
        events("failed")
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
    }
}

tasks.register<Test>("pendingTest") {
    description = "Runs specification tests whose implementation task has not started yet (ADR-009)."
    group = "verification"
    testClassesDirs = sourceSets.test.get().output.classesDirs
    classpath = sourceSets.test.get().runtimeClasspath
    useJUnitPlatform {
        includeTags("pending")
    }
    shouldRunAfter(tasks.test)
}

// K-1482 (ADR-277 #11): the agent coach's launch gate against the real model — data/coach/agent-scenarios.json through the server's own
// coach (AgentEvaluation), synthetic data only. A tool run by hand (tools/llm_eval.py --set agent scores it), never part of build or CI:
// it needs the OpenAI key (KEEL_OPENAI_API_KEY or ~/.config/keel/openai.env, read inside the run, never printed). -Pruns, -Pmodel,
// -PmaxOutput, -Peffort, -Pthreads, -Ponly=<id,id>, -Preport=<path>. The defaults are production's (application-prod.yml, K-1486):
// gpt-6-luna, effort none. gpt-6-luna is an alias with no dated snapshot: rerun this gate whenever OpenAI updates it (ADR-277 Ek 9).
tasks.register<JavaExec>("agentEval") {
    description = "Runs the agent coach's scenarios against the real model (paid; key required) and writes one JSON line per turn."
    group = "verification"
    classpath = sourceSets.test.get().runtimeClasspath
    mainClass.set("app.keel.coach.AgentEvaluation")
    workingDir = projectDir
    args = listOf(
        "../data/coach/agent-scenarios.json",
        (project.findProperty("report") ?: "build/agent-eval.jsonl").toString(),
        (project.findProperty("runs") ?: "3").toString(),
        (project.findProperty("model") ?: "gpt-6-luna").toString(),
        (project.findProperty("maxOutput") ?: "600").toString(),
        (project.findProperty("effort") ?: "none").toString(),
        (project.findProperty("threads") ?: "6").toString(),
        (project.findProperty("only") ?: "").toString()
    )
}

// K-1285: the food search measured on the production food table, read only over SSH (SearchEvaluation). A tool run by hand, not
// part of build or CI. Args: the cases file and the report path; -Pssh=<host> for another SSH host than keel-vps.
tasks.register<JavaExec>("foodSearchEval") {
    description = "Measures the food search on the evaluation set against the production food table (read only, over SSH)."
    group = "verification"
    classpath = sourceSets.test.get().runtimeClasspath
    mainClass.set("app.keel.nutrition.SearchEvaluation")
    workingDir = projectDir
    systemProperty("keel.eval.ssh", (project.findProperty("ssh") ?: "keel-vps").toString())
    args = listOf(
        (project.findProperty("cases") ?: "src/test/resources/nutrition/search-eval.json").toString(),
        (project.findProperty("report") ?: "build/search-eval.md").toString()
    )
}
