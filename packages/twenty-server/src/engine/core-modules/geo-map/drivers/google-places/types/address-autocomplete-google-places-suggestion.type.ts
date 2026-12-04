import { type AddressAutocompleteGooglePlacesPlacePrediction } from 'src/engine/core-modules/geo-map/drivers/google-places/types/address-autocomplete-google-places-prediction.type';

export type AddressAutocompleteGooglePlacesSuggestion = {
  placePrediction?: AddressAutocompleteGooglePlacesPlacePrediction;
  queryPrediction?: {
    text?: {
      text?: string;
    };
  };
};
