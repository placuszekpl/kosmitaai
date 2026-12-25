package pl.kosmita.ai;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import net.minecraft.client.Minecraft;

final class KosmitaApi {
    private static final String ENDPOINT = "https://kosmitaai.mazurkazimierz17.workers.dev";
    private static final HttpClient HTTP = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(15)).build();
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor(r -> {
        Thread thread = new Thread(r, "KosmitaAI-API");
        thread.setDaemon(true);
        return thread;
    });
    private static final List<JsonObject> HISTORY = new ArrayList<>();

    private KosmitaApi() {}

    static synchronized void ask(String prompt, Consumer<String> callback) {
        String language = Minecraft.getInstance().getLanguageManager().getSelected();
        ask(prompt, language, callback);
    }

    static synchronized void ask(String prompt, String language, Consumer<String> callback) {
        JsonObject user = new JsonObject();
        user.addProperty("role", "user");
        JsonArray parts = new JsonArray();
        JsonObject part = new JsonObject();
        part.addProperty("text", prompt);
        parts.add(part);
        user.add("parts", parts);
        HISTORY.add(user);
        while (HISTORY.size() > 20) HISTORY.remove(0);

        // Keep the established custom joke in Polish; other locales use the normal AI response.
        if (language.toLowerCase().startsWith("pl")
            && prompt.matches("(?i)^ile\\s+to\\s*1\\s*\\+\\s*1\\s*[?!.,]*$")) {
            String answer = "przepraszam ale mój leniwy tworca nie chce ruszyc dupy i nie wiem";
            addModelMessage(answer);
            callback.accept(answer);
            return;
        }

        JsonObject body = new JsonObject();
        JsonArray contents = new JsonArray();
        HISTORY.forEach(contents::add);
        body.add("contents", contents);
        Locale selectedLocale = Locale.forLanguageTag(language.replace('_', '-'));
        String languageCode = selectedLocale.getLanguage().toLowerCase(Locale.ROOT);
        body.addProperty("language", languageCode.isBlank() ? "pl" : languageCode);
        String payload = body.toString();

        EXECUTOR.submit(() -> {
            try {
                HttpRequest request = HttpRequest.newBuilder(URI.create(ENDPOINT))
                    .timeout(Duration.ofSeconds(60))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(payload, StandardCharsets.UTF_8))
                    .build();
                HttpResponse<String> response = HTTP.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
                JsonObject result = JsonParser.parseString(response.body()).getAsJsonObject();
                if (response.statusCode() < 200 || response.statusCode() >= 300) {
                    throw new IllegalStateException(result.has("error") ? result.get("error").getAsString() : "HTTP " + response.statusCode());
                }
                String answer = result.has("text") ? result.get("text").getAsString() : "No response received.";
                synchronized (KosmitaApi.class) {
                    addModelMessage(answer);
                }
                callback.accept(answer);
            } catch (Exception exception) {
                callback.accept("Connection error: " + exception.getMessage());
            }
        });
    }

    private static void addModelMessage(String answer) {
        JsonObject model = new JsonObject();
        model.addProperty("role", "model");
        JsonArray answerParts = new JsonArray();
        JsonObject answerPart = new JsonObject();
        answerPart.addProperty("text", answer);
        answerParts.add(answerPart);
        model.add("parts", answerParts);
        HISTORY.add(model);
        while (HISTORY.size() > 20) HISTORY.remove(0);
    }

    static synchronized void clearHistory() {
        HISTORY.clear();
    }
}
