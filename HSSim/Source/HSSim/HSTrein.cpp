// HS Sim: de Nimbus TGV rijden met de echte HS DMI (zie HSTrein.h).

#include "HSTrein.h"

#include "Camera/CameraComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#include "SWebBrowser.h"
#include "Widgets/Layout/SBox.h"

static const TCHAR* DMI_URL = TEXT("https://mister-yoshi.github.io/HS_DMI.html?hs3d=1");
static const float M = 100.f; // meter → centimeter

AHSTrein::AHSTrein()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Wortel"));
	Bok = CreateDefaultSubobject<UCameraComponent>(TEXT("Bok"));
	Bok->SetupAttachment(RootComponent);
	Bok->SetFieldOfView(75.f);
}

void AHSTrein::Toon(const FString& Tekst, const FColor& Kleur, float Duur)
{
	if (GEngine) GEngine->AddOnScreenDebugMessage(1001, Duur, Kleur, Tekst);
}

bool AHSTrein::LeesRoute()
{
	const FString Pad = FPaths::ConvertRelativePathToFull(FPaths::ProjectDir() / RouteBestand);
	FString Tekst;
	if (!FFileHelper::LoadFileToString(Tekst, *Pad)) { Toon(TEXT("HS: routebestand niet gevonden: ") + Pad, FColor::Red, 30.f); return false; }
	TSharedPtr<FJsonObject> R;
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Tekst), R) || !R.IsValid()) { Toon(TEXT("HS: routebestand is geen geldige JSON"), FColor::Red, 30.f); return false; }

	// het spoor van de trein: alle stukken waarvan de id met "trein" begint
	Spoor.Reset();
	for (const TSharedPtr<FJsonValue>& S : R->GetArrayField(TEXT("sporen")))
	{
		const TSharedPtr<FJsonObject> O = S->AsObject();
		if (!O->GetStringField(TEXT("id")).StartsWith(TEXT("trein"))) continue;
		for (const TSharedPtr<FJsonValue>& P : O->GetArrayField(TEXT("pts")))
		{
			const TArray<TSharedPtr<FJsonValue>>& XY = P->AsArray();
			Spoor.Add(FVector2D(XY[0]->AsNumber(), XY[1]->AsNumber()));
		}
	}
	Spoor.Sort([](const FVector2D& A, const FVector2D& B) { return A.X < B.X; });
	if (Spoor.Num() < 2) { Toon(TEXT("HS: geen spoor van de trein in het routebestand"), FColor::Red, 30.f); return false; }

	const TSharedPtr<FJsonObject>* T;
	if (R->TryGetObjectField(TEXT("trein"), T)) TreinLengte = (float)(*T)->GetNumberField(TEXT("lengte"));
	Stopbord = (float)R->GetNumberField(TEXT("lengte"));

	// het startbericht voor de DMI komt kant-en-klaar uit het bestand (lijn, richting, van, naar, trein, wissels)
	const TSharedPtr<FJsonObject> Start = R->GetObjectField(TEXT("dmi"))->GetObjectField(TEXT("start"));
	Start->SetStringField(TEXT("lang"), Taal);
	StartJson.Reset();
	FJsonSerializer::Serialize(Start.ToSharedRef(), TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&StartJson));
	return true;
}

float AHSTrein::SpoorY(float X) const
{
	if (X <= Spoor[0].X) return (float)Spoor[0].Y;
	for (int32 i = 1; i < Spoor.Num(); ++i)
		if (X <= Spoor[i].X)
		{
			const FVector2D A = Spoor[i - 1], B = Spoor[i];
			return (float)(B.X > A.X ? FMath::Lerp(A.Y, B.Y, (X - A.X) / (B.X - A.X)) : B.Y);
		}
	return (float)Spoor.Last().Y;
}

FTransform AHSTrein::Neus(float P) const
{
	// stijf stel zoals op de site: neus op het spoor, richting naar de staart (koorde over de treinlengte)
	const float Y = SpoorY(P), Ys = SpoorY(P - TreinLengte);
	const float Hoek = FMath::RadiansToDegrees(FMath::Atan2(Y - Ys, TreinLengte));
	return FTransform(FRotator(0.f, -Hoek, 0.f), FVector(P * M, -Y * M, 0.f)); // UE: Y = −y
}

void AHSTrein::Stuur(const FString& JsonObject)
{
	// in UE is de DMI zelf het bovenste venster: postMessage naar zichzelf (zie HS_DMI.html)
	if (Browser.IsValid()) Browser->ExecuteJavascript(FString::Printf(TEXT("window.postMessage(%s,location.origin)"), *JsonObject));
}

void AHSTrein::StuurStart()
{
	Hendel = 0;
	Fase = EFase::Laden;
	Stuur(StartJson);
}

void AHSTrein::BeginPlay()
{
	Super::BeginPlay();
	if (!LeesRoute()) return;

	// de trein onthouden ten opzichte van de neus op de startplek
	const FTransform N0 = Neus(0.f);
	Relatief.Reset();
	for (AActor* A : Trein) Relatief.Add(A ? A->GetActorTransform().GetRelativeTransform(N0) : FTransform::Identity);
	if (Trein.Num() == 0) Toon(TEXT("HS: zet de Nimbus bij HSTrein > HS > Trein (Details)"), FColor::Orange, 30.f);

	if (APlayerController* PC = GetWorld()->GetFirstPlayerController())
	{
		PC->SetViewTarget(this);
		PC->bShowMouseCursor = false;
	}

	// de echte DMI rechtsonder; klikken gaat niet (bediening met toetsen), zodat het toetsenbord bij het spel blijft
	if (GEngine && GEngine->GameViewport)
	{
		Houder = SNew(SBox).HAlign(HAlign_Right).VAlign(VAlign_Bottom).Padding(16.f).Visibility(EVisibility::HitTestInvisible)
		[
			SNew(SBox).WidthOverride(DmiGrootte.X).HeightOverride(DmiGrootte.Y)
			[
				SAssignNew(Browser, SWebBrowser).InitialURL(TEXT("about:blank")).ShowControls(false).ShowAddressBar(false)
			]
		];
		GEngine->GameViewport->AddViewportWidgetContent(Houder.ToSharedRef(), 10);
		Browser->BindUObject(TEXT("hsdmi"), this, true);
		Browser->LoadURL(DMI_URL);
	}
	Toon(TEXT("HS DMI laden…"), FColor::White, 10.f);
}

void AHSTrein::EndPlay(const EEndPlayReason::Type Reden)
{
	if (Browser.IsValid()) Browser->UnbindUObject(TEXT("hsdmi"), this, true);
	if (Houder.IsValid() && GEngine && GEngine->GameViewport) GEngine->GameViewport->RemoveViewportWidgetContent(Houder.ToSharedRef());
	Browser.Reset();
	Houder.Reset();
	Super::EndPlay(Reden);
}

void AHSTrein::Bericht(const FString& Json)
{
	TSharedPtr<FJsonObject> O;
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json), O) || !O.IsValid()) return;
	const FString Soort = O->GetStringField(TEXT("hs3d"));

	if (Soort == TEXT("ready")) { Klaar = true; StuurStart(); }
	else if (Soort == TEXT("err")) Toon(TEXT("HS DMI: fout (") + O->GetStringField(TEXT("why")) + TEXT(")"), FColor::Red, 20.f);
	else if (Soort == TEXT("route"))
	{
		const TArray<TSharedPtr<FJsonValue>>& Stops = O->GetArrayField(TEXT("stops"));
		if (Stops.Num()) Stopbord = (float)Stops.Last()->AsObject()->GetNumberField(TEXT("pos"));
		Fase = EFase::Instappen;
		Toon(TEXT("Instappen in Rutledge Centraal. Enter = Vertrek"), FColor::Yellow, 15.f);
	}
	else if (Soort == TEXT("st"))
	{
		Pos = (float)O->GetNumberField(TEXT("pos"));
		V = (float)O->GetNumberField(TEXT("v"));
		Op = O->GetNumberField(TEXT("on")) != 0;
		bool B = false;
		Noodrem = O->TryGetBoolField(TEXT("eb"), B) ? B : O->GetNumberField(TEXT("eb")) != 0;
		Ack = O->TryGetBoolField(TEXT("ack"), B) && B;
		const TSharedPtr<FJsonObject>* C;
		Cab = O->TryGetObjectField(TEXT("cab"), C) ? (*C)->GetStringField(TEXT("t")) : FString();

		if (Fase == EFase::Rijden && !Op && V < 0.5f)
		{
			Fase = EFase::Aangekomen;
			const float D = Pos - Stopbord;
			Toon(FString::Printf(TEXT("Aangekomen in Rutledge Airport: %+.1f m van het stopbord. %s  (R = opnieuw)"), D,
				FMath::Abs(D) <= 20.f ? TEXT("Netjes gestopt!") : TEXT("Te ver van het stopbord.")), FMath::Abs(D) <= 20.f ? FColor::Green : FColor::Orange, 30.f);
		}
		else if (Fase == EFase::Rijden && Op && Pos > Stopbord + 150.f)
		{
			Fase = EFase::Voorbij;
			Stuur(TEXT("{\"hs3d\":\"hold\",\"on\":1}"));
			Toon(TEXT("Stopbord voorbij! Remmen en opnieuw beginnen (R)."), FColor::Red, 30.f);
		}
	}
}

void AHSTrein::Tick(float DeltaTime)
{
	Super::Tick(DeltaTime);
	if (Spoor.Num() < 2) return;

	// bediening (toetsen worden elk beeld gelezen: werkt met gewone en Enhanced Input)
	if (APlayerController* PC = GetWorld()->GetFirstPlayerController())
	{
		auto Net = [PC](const FKey& K) { return PC->WasInputKeyJustPressed(K); };
		int32 Oud = Hendel;
		if (Net(EKeys::W) || Net(EKeys::Up)) Hendel = FMath::Min(100, Hendel + 10);
		if (Net(EKeys::S) || Net(EKeys::Down)) Hendel = FMath::Max(-100, Hendel - 10);
		if (Net(EKeys::X)) Hendel = 0;
		if (Net(EKeys::B)) Hendel = -100;
		if (Hendel != Oud) Stuur(FString::Printf(TEXT("{\"hs3d\":\"lv\",\"lv\":%.1f}"), Hendel / 100.f));
		if (Net(EKeys::SpaceBar)) Stuur(TEXT("{\"hs3d\":\"ack\"}"));
		if (Net(EKeys::Enter) && Fase == EFase::Instappen)
		{
			Stuur(TEXT("{\"hs3d\":\"snd\"}"));
			Stuur(TEXT("{\"hs3d\":\"hold\",\"on\":0}"));
			Fase = EFase::Rijden;
			Toon(TEXT("Vertrek! W of pijl omhoog gas, S of pijl omlaag remmen, X nul, B volle rem, spatie ACK"), FColor::Green, 8.f);
		}
		if (Net(EKeys::R) && Klaar && V < 0.5f) StuurStart();
		if (PC->IsInputKeyDown(EKeys::Left)) KijkYaw = FMath::Max(-80.f, KijkYaw - 60.f * DeltaTime);
		if (PC->IsInputKeyDown(EKeys::Right)) KijkYaw = FMath::Min(80.f, KijkYaw + 60.f * DeltaTime);
		if (Net(EKeys::C)) KijkYaw = 0.f;
	}

	// trein en camera op de plek die de DMI geeft
	const FTransform N = Neus(Pos);
	for (int32 i = 0; i < Trein.Num() && i < Relatief.Num(); ++i)
		if (Trein[i]) Trein[i]->SetActorTransform(Relatief[i] * N);
	const FVector Oog = N.TransformPosition(FVector(BokPositie.X, -BokPositie.Y, BokPositie.Z) * M);
	Bok->SetWorldLocationAndRotation(Oog, (N.GetRotation() * FRotator(0.f, KijkYaw, 0.f).Quaternion()).Rotator());

	if (GEngine && Klaar)
		GEngine->AddOnScreenDebugMessage(1000, 0.f, Noodrem ? FColor::Red : FColor::White, FString::Printf(
			TEXT("Hendel %s   %.0f km/h   cab %s   nog %.0f m%s"),
			*(Hendel > 0 ? FString::Printf(TEXT("gas %d%%"), Hendel) : Hendel < 0 ? FString::Printf(TEXT("rem %d%%"), -Hendel) : FString(TEXT("nul"))),
			V, *Cab, FMath::Max(0.f, Stopbord - Pos), Noodrem ? TEXT("   NOODREM: stilstaan, dan spatie (ACK)") : Ack ? TEXT("   spatie = ACK") : TEXT("")));
}
