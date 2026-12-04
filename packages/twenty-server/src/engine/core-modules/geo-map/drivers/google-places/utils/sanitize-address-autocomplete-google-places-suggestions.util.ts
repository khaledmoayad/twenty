import { isNonEmptyString } from '@sniptt/guards';
import { isNonEmptyArray } from 'twenty-shared/utils';

import { type AddressAutocompleteGooglePlacesSuggestion } from 'src/engine/core-modules/geo-map/drivers/google-places/types/address-autocomplete-google-places-suggestion.type';
import { type GeoMapAutocompleteSanitizedResult } from 'src/engine/core-modules/geo-map/types/geo-map-autocomplete-sanitized-result.type';

export const sanitizeAddressAutocompleteGooglePlacesSuggestions = (
  suggestions: AddressAutocompleteGooglePlacesSuggestion[],
): GeoMapAutocompleteSanitizedResult[] => {
  if (!isNonEmptyArray(suggestions)) {
    return [];
  }

  return suggestions.flatMap(({ placePrediction }) => {
    const placeId = placePrediction?.placeId;
    const text = placePrediction?.text?.text;

    if (!isNonEmptyString(placeId) || !isNonEmptyString(text)) {
      return [];
    }

    return [{ text, placeId }];
  });
};
