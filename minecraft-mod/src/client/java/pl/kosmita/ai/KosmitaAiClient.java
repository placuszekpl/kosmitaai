package pl.kosmita.ai;

import com.mojang.brigadier.arguments.StringArgumentType;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandManager;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandRegistrationCallback;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.Component;

public final class KosmitaAiClient implements ClientModInitializer {
    @Override
    public void onInitializeClient() {
        ClientCommandRegistrationCallback.EVENT.register((dispatcher, registryAccess) ->
            dispatcher.register(ClientCommandManager.literal("kosmita")
                .executes(context -> {
                    Minecraft.getInstance().gui.setScreen(new KosmitaScreen());
                    return 1;
                })
                .then(ClientCommandManager.argument("wiadomosc", StringArgumentType.greedyString())
                    .executes(context -> {
                        String prompt = StringArgumentType.getString(context, "wiadomosc");
                        Minecraft client = Minecraft.getInstance();
                        client.execute(() -> client.gui.hud.getChat().addMessage(
                            Component.literal("§dKosmitaAI §7» §fWysyłam wiadomość...")));
                        KosmitaApi.ask(prompt, answer -> client.execute(() ->
                            client.gui.hud.getChat().addMessage(
                                Component.literal("§dKosmitaAI §7» §f" + answer))));
                        return 1;
                    }))
            )
        );
    }
}
