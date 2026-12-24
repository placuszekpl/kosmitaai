package pl.kosmita.ai;

import com.mojang.brigadier.arguments.StringArgumentType;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandRegistrationCallback;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.Component;

import static net.minecraft.commands.Commands.argument;
import static net.minecraft.commands.Commands.literal;

public final class KosmitaAiClient implements ClientModInitializer {
    @Override
    public void onInitializeClient() {
        ClientCommandRegistrationCallback.EVENT.register((dispatcher, registryAccess) ->
            dispatcher.register(literal("kosmita")
                .executes(context -> {
                    Minecraft.getInstance().setScreen(new KosmitaScreen());
                    return 1;
                })
                .then(argument("wiadomosc", StringArgumentType.greedyString())
                    .executes(context -> {
                        String prompt = StringArgumentType.getString(context, "wiadomosc");
                        Minecraft client = Minecraft.getInstance();
                        if (client.player != null) {
                            client.player.displayClientMessage(Component.literal("§dKosmitaAI §7» §fWysyłam wiadomość..."), false);
                        }
                        KosmitaApi.ask(prompt, answer -> client.execute(() -> {
                            if (client.player != null) {
                                client.player.displayClientMessage(Component.literal("§dKosmitaAI §7» §f" + answer), false);
                            }
                        }));
                        return 1;
                    }))
            )
        );
    }
}
