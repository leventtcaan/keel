package app.keel.consent;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** The consent module's own parameters, read from the phone's parameter files (ADR-029). */
@Configuration(proxyBeanMethods = false)
class ConsentConfiguration {

    /** The header the phone says its build in (K-1487, ADR-277 Ek 10), from data/parameters/quota.yaml. */
    @Bean
    AppBuild appBuild() {
        return AppBuild.fromClasspath();
    }
}
