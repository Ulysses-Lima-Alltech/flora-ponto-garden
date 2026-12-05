package br.com.pontogarden.flora;

import android.os.CancellationSignal;
import androidx.core.content.ContextCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

@CapacitorPlugin(name = "FloraGoogleAuth")
public class FloraGoogleAuthPlugin extends Plugin {
    @PluginMethod
    public void signIn(PluginCall call) {
        String clientId = call.getString("clientId");
        if (clientId == null || !clientId.endsWith(".apps.googleusercontent.com")) {
            call.reject("Google não configurado.", "GOOGLE_FAILED");
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                CredentialManager manager = CredentialManager.create(getActivity());
                GetCredentialRequest request = new GetCredentialRequest.Builder()
                    .addCredentialOption(new GetSignInWithGoogleOption.Builder(clientId).build())
                    .build();
                manager.getCredentialAsync(getActivity(), request, new CancellationSignal(),
                    ContextCompat.getMainExecutor(getActivity()),
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override public void onResult(GetCredentialResponse response) {
                            try {
                                Credential credential = response.getCredential();
                                if (!(credential instanceof CustomCredential) ||
                                    !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                                    call.reject("Credencial não reconhecida.", "GOOGLE_FAILED"); return;
                                }
                                String token = GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken();
                                JSObject result = new JSObject();
                                result.put("idToken", token);
                                call.resolve(result);
                            } catch (Exception ignored) { call.reject("Credencial inválida.", "GOOGLE_FAILED"); }
                        }
                        @Override public void onError(GetCredentialException error) {
                            call.reject("Não foi possível entrar com Google.",
                                error instanceof GetCredentialCancellationException ? "GOOGLE_CANCELLED" : "GOOGLE_FAILED");
                        }
                    });
            } catch (Exception ignored) { call.reject("Google indisponível.", "GOOGLE_FAILED"); }
        });
    }

    @PluginMethod
    public void clearState(PluginCall call) {
        try {
            CredentialManager.create(getActivity()).clearCredentialStateAsync(
                new ClearCredentialStateRequest(), new CancellationSignal(),
                ContextCompat.getMainExecutor(getActivity()),
                new CredentialManagerCallback<Void, ClearCredentialException>() {
                    @Override public void onResult(Void ignored) { call.resolve(); }
                    @Override public void onError(ClearCredentialException ignored) { call.resolve(); }
                });
        } catch (Exception ignored) { call.resolve(); }
    }
}
