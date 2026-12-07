package com.ayaantrix.collector.template.seed;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import java.util.List;
import static org.assertj.core.api.Assertions.*;

class BuiltInTemplateHistoryTests {
    private final JsonMapper json = JsonMapper.builder().build();
    private JsonNode entry(String key, int version, String title) {
        return json.createObjectNode().put("key",key).put("version",version)
            .put("title",title).put("projectType","WEBSITE").put("industry","GENERAL");
    }
    @Test void releasesCanAddNewKeysAndReviseOnlySelectedTemplatesInAnyOrder() {
        var a = entry("a",1,"A"); var b = entry("b",1,"B");
        var b2 = entry("b",2,"B"); var a2 = entry("a",2,"A");
        var c = entry("c",1,"C"); var b3 = entry("b",3,"B");
        assertThat(BuiltInTemplateSeeder.validateHistory(List.of(
            List.of(a,b),List.of(b2,a2),List.of(c,b3))))
            .containsExactly(a,b,b2,a2,c,b3);
    }
    @Test void duplicateKeysInOneReleaseAreRejected() {
        assertThatThrownBy(() -> BuiltInTemplateSeeder.validateHistory(List.of(
            List.of(entry("a",1,"A"),entry("a",2,"A"))))).isInstanceOf(IllegalStateException.class);
    }
    @Test void gapsAndNonInitialVersionsAreRejected() {
        assertThatThrownBy(() -> BuiltInTemplateSeeder.validateHistory(List.of(
            List.of(entry("a",2,"A"))))).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> BuiltInTemplateSeeder.validateHistory(List.of(
            List.of(entry("a",1,"A")),List.of(entry("a",3,"A"))))).isInstanceOf(IllegalStateException.class);
    }
    @Test void publishedIdentityCannotChange() {
        assertThatThrownBy(() -> BuiltInTemplateSeeder.validateHistory(List.of(
            List.of(entry("a",1,"A")),List.of(entry("a",2,"Changed"))))).isInstanceOf(IllegalStateException.class);
    }
}
