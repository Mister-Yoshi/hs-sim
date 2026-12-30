// HS Sim: de Nimbus TGV rijden met de echte HS DMI.
// Snelheid, remmen, bewaking en cabinesein komen ALTIJD uit HS_DMI.html (Web Browser, brug "hsdmi").
// Deze klasse rekent niets na: ze stuurt de hendel door en zet de trein op de plek die de DMI geeft.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "HSTrein.generated.h"

class UCameraComponent;
class SWebBrowser;
class SWidget;

UCLASS()
class HSSIM_API AHSTrein : public AActor
{
	GENERATED_BODY()

public:
	AHSTrein();

	/** De actor(s) van de Nimbus in het level. Zet de trein met zijn neus op de startplek (TargetPoint "HS Start neus Nimbus"). */
	UPROPERTY(EditAnywhere, Category = "HS")
	TArray<TObjectPtr<AActor>> Trein;

	/** Routebestand uit tools/hsroute.mjs, vanaf de projectmap (HSSim/). */
	UPROPERTY(EditAnywhere, Category = "HS")
	FString RouteBestand = TEXT("../data/route-rutledge-centraal-rutledge-airport.json");

	/** Ooghoogte van de machinist, in meter vanaf de neus: X naar achteren negatief, Y naar links, Z omhoog. */
	UPROPERTY(EditAnywhere, Category = "HS")
	FVector BokPositie = FVector(-3.0, 0.6, 3.3);

	/** Grootte van de DMI rechtsonder in beeld (pixels). */
	UPROPERTY(EditAnywhere, Category = "HS")
	FVector2D DmiGrootte = FVector2D(560, 420);

	/** Taal van de DMI: nl of fr (de DMI kent geen Duits). */
	UPROPERTY(EditAnywhere, Category = "HS")
	FString Taal = TEXT("nl");

	UPROPERTY(VisibleAnywhere, Category = "HS")
	TObjectPtr<UCameraComponent> Bok;

	/** Hier praat de DMI tegen (window.ue.hsdmi.bericht(json)). */
	UFUNCTION()
	void Bericht(const FString& Json);

protected:
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reden) override;

public:
	virtual void Tick(float DeltaTime) override;

private:
	bool LeesRoute();
	float SpoorY(float X) const;
	FTransform Neus(float Pos) const;
	void Stuur(const FString& JsonObject);
	void StuurStart();
	void Toon(const FString& Tekst, const FColor& Kleur, float Duur = 6.f);

	// route uit het bestand (meter): spoor van de trein als y(x)
	TArray<FVector2D> Spoor;
	float TreinLengte = 202.f;
	FString StartJson;
	float Stopbord = 0.f;

	// stand uit de DMI
	float Pos = 0.f, V = 0.f;
	bool Op = false, Noodrem = false, Ack = false, Klaar = false;
	FString Cab;

	enum class EFase : uint8 { Laden, Instappen, Rijden, Aangekomen, Voorbij };
	EFase Fase = EFase::Laden;
	int32 Hendel = 0; // −100 … 100, stappen van 10, zoals op de site
	float KijkYaw = 0.f;

	TArray<FTransform> Relatief; // trein ten opzichte van de neus bij pos 0
	TSharedPtr<SWebBrowser> Browser;
	TSharedPtr<SWidget> Houder;
};
